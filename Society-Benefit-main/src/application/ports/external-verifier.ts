import type { ExtractionClaim } from '@/shared/validation/triage-output-schema';
import type { EvidenceRecord } from '@/shared/validation/triage-plan-schema';

/** ExternalVerifierPort exported symbol. */
export interface ExternalVerifierPort {
  verifyClaims(params: {
    readonly claims: readonly ExtractionClaim[];
    readonly medications: readonly string[];
    readonly locations: readonly string[];
    readonly nowIso: string;
    readonly signal?: AbortSignal;
  }): Promise<EvidenceRecord[]>;
}
