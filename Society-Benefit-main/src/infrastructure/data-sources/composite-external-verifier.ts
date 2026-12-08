import type { ExternalVerifierPort } from '@/application/ports/external-verifier';
import type { ExtractionClaim } from '@/shared/validation/triage-output-schema';
import type { EvidenceRecord } from '@/shared/validation/triage-plan-schema';
import { verifyLocationWeather } from './nws-weather-verifier';
import { verifyMedicationWithOpenFda } from './openfda-medication-verifier';

/** ExternalVerifierConfig exported symbol. */
export interface ExternalVerifierConfig {
  readonly enabled: boolean;
  readonly timeoutMs: number;
  readonly fetchFn?: typeof fetch;
}

const MAX_MED_LOOKUPS = 3;
const MAX_LOCATION_LOOKUPS = 2;

function deduplicateCaseInsensitive(values: readonly string[], limit: number): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of values) {
    const trimmed = raw.trim();
    const key = trimmed.toLowerCase();
    if (trimmed.length === 0 || seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(trimmed);
    if (result.length >= limit) {
      break;
    }
  }
  return result;
}

/** CompositeExternalVerifier exported symbol. */
export class CompositeExternalVerifier implements ExternalVerifierPort {
  private readonly config: ExternalVerifierConfig;

  constructor(config: ExternalVerifierConfig) {
    this.config = config;
  }

  private buildBaseParams(nowIso: string, signal?: AbortSignal) {
    return {
      timeoutMs: this.config.timeoutMs,
      nowIso,
      ...(this.config.fetchFn ? { fetchFn: this.config.fetchFn } : {}),
      ...(signal ? { signal } : {}),
    };
  }

  async verifyClaims(params: {
    readonly claims: readonly ExtractionClaim[];
    readonly medications: readonly string[];
    readonly locations: readonly string[];
    readonly nowIso: string;
    readonly signal?: AbortSignal;
  }): Promise<EvidenceRecord[]> {
    if (!this.config.enabled) {
      return [];
    }

    const base = this.buildBaseParams(params.nowIso, params.signal);
    const meds = deduplicateCaseInsensitive(params.medications, MAX_MED_LOOKUPS);
    const locs = deduplicateCaseInsensitive(params.locations, MAX_LOCATION_LOOKUPS);

    const tasks: Array<Promise<EvidenceRecord>> = [
      ...meds.map((drugName) => verifyMedicationWithOpenFda({ ...base, drugName })),
      ...locs.map((location) => verifyLocationWeather({ ...base, location })),
    ];

    const settled = await Promise.allSettled(tasks);
    return settled
      .filter((item): item is PromiseFulfilledResult<EvidenceRecord> => item.status === 'fulfilled')
      .map((item) => item.value);
  }
}
