import type { NormalizedTriageInput } from '@/domain/models/normalized-triage-input';
import type { GeminiExtraction } from '@/shared/validation/triage-output-schema';

/** ExtractionResult exported symbol. */
export interface ExtractionResult {
  readonly extraction: GeminiExtraction;
  readonly modelUsed: string;
  readonly isTestFixtureResponse: boolean;
  readonly latencyMs: number;
}

/** TriageExtractorPort exported symbol. */
export interface TriageExtractorPort {
  extract(input: NormalizedTriageInput, signal?: AbortSignal): Promise<ExtractionResult>;
}
