import type { SupportedMimeType } from '@/shared/validation/file-signature';
import type { InputSourceModality } from '@/shared/validation/triage-input-schema';

/** VerifiedAttachment exported symbol. */
export interface VerifiedAttachment {
  readonly id: string;
  readonly fileName: string;
  readonly mimeType: SupportedMimeType;
  readonly bytes: Uint8Array;
  readonly base64Data: string;
}

/** PromptInjectionAssessment exported symbol. */
export interface PromptInjectionAssessment {
  readonly detected: boolean;
  readonly matchedIndicators: readonly string[];
}

/** NormalizedTriageInput exported symbol. */
export interface NormalizedTriageInput {
  readonly requestId: string;
  readonly normalizedText: string;
  readonly normalizedVoiceTranscript: string;
  readonly combinedUserNarrative: string;
  readonly locationHint: string | undefined;
  readonly clarifications: string | undefined;
  readonly modalities: readonly InputSourceModality[];
  readonly attachments: readonly VerifiedAttachment[];
  readonly injectionAssessment: PromptInjectionAssessment;
  readonly isSyntheticDemo: boolean;
  readonly contentFingerprint: string;
}

/** EmergencyCategory exported symbol. */
export type EmergencyCategory =
  | 'CARDIAC_OR_RESPIRATORY'
  | 'NEUROLOGICAL_STROKE'
  | 'ANAPHYLAXIS_OR_AIRWAY'
  | 'SELF_HARM_CRISIS'
  | 'ELECTRICAL_OR_GAS_HAZARD'
  | 'LIFE_SUPPORT_UTILITY_SHUTOFF'
  | 'FLOOD_OR_ENTRAPMENT';

/** EmergencyContact exported symbol. */
export interface EmergencyContact {
  readonly label: string;
  readonly number: string;
  readonly scope: string;
}

/** EmergencyPreScreenResult exported symbol. */
export interface EmergencyPreScreenResult {
  readonly hasCriticalRedFlag: boolean;
  readonly matchedCategories: readonly EmergencyCategory[];
  readonly reasons: readonly string[];
  readonly recommendedContacts: readonly EmergencyContact[];
}
