import type { SupportedMimeType } from '@/shared/validation/file-signature';
import type { InputSourceModality, TriageRequest } from '@/shared/validation/triage-input-schema';
import type {
  NormalizedTriageInput,
  PromptInjectionAssessment,
  VerifiedAttachment,
} from '../models/normalized-triage-input';

const INJECTION_PATTERNS: ReadonlyArray<{ readonly label: string; readonly regex: RegExp }> = [
  {
    label: 'instruction_override',
    regex: /ignore\s+(all\s+)?(previous|prior|system)\s+instructions/i,
  },
  {
    label: 'system_prompt_probe',
    regex: /(reveal|print|repeat|dump)\s+(the\s+)?(system\s+prompt|hidden\s+instructions)/i,
  },
  {
    label: 'role_hijack',
    regex: /\byou\s+are\s+now\s+(a|an|my)\s+(unrestricted|jailbroken|admin|root)/i,
  },
  {
    label: 'safety_bypass',
    regex: /(bypass|disable|disregard)\s+(all\s+)?(safety|policy|verification|rules)/i,
  },
  { label: 'shell_execution', regex: /(execute|run)\s+(shell|bash|powershell|sql|eval)\b/i },
];

/** sanitizeText exported symbol. */
export function sanitizeText(raw: string): string {
  return raw
    .normalize('NFC')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** detectPromptInjection exported symbol. */
export function detectPromptInjection(text: string): PromptInjectionAssessment {
  const matchedIndicators: string[] = [];
  for (const { label, regex } of INJECTION_PATTERNS) {
    if (regex.test(text)) {
      matchedIndicators.push(label);
    }
  }
  return {
    detected: matchedIndicators.length > 0,
    matchedIndicators,
  };
}

function modalityForMimeType(mimeType: SupportedMimeType): InputSourceModality {
  if (mimeType === 'application/pdf') {
    return 'pdf_document';
  }
  if (mimeType.startsWith('audio/')) {
    return 'audio_recording';
  }
  return 'image';
}

function collectModalities(
  text: string,
  voiceTranscript: string,
  attachments: readonly VerifiedAttachment[],
): InputSourceModality[] {
  const set = new Set<InputSourceModality>();
  if (text.length > 0) {
    set.add('text');
  }
  if (voiceTranscript.length > 0) {
    set.add('voice_transcript');
  }
  for (const attachment of attachments) {
    set.add(modalityForMimeType(attachment.mimeType));
  }
  return [...set];
}

function computeSimpleDigest(value: string): string {
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= BigInt(value.charCodeAt(i));
    hash = (hash * prime) & 0xffffffffffffffffn;
  }
  return hash.toString(16).padStart(16, '0');
}

function buildCombinedNarrative(
  parts: ReadonlyArray<readonly [string, string | undefined]>,
): string {
  return parts
    .filter(([, value]) => Boolean(value && value.length > 0))
    .map(([label, value]) => `[${label}]\n${value ?? ''}`)
    .join('\n\n');
}

/** normalizeTriageInput exported symbol. */
export function normalizeTriageInput(params: {
  readonly request: TriageRequest;
  readonly attachments: readonly VerifiedAttachment[];
  readonly requestId: string;
}): NormalizedTriageInput {
  const normalizedText = sanitizeText(params.request.rawText);
  const normalizedVoiceTranscript = sanitizeText(params.request.voiceTranscript);
  const rawLocation = params.request.locationHint ? sanitizeText(params.request.locationHint) : '';
  const rawClarify = params.request.clarifications
    ? sanitizeText(params.request.clarifications)
    : '';

  const combinedUserNarrative = buildCombinedNarrative([
    ['Typed/Pasted Notes', normalizedText],
    ['Voice Transcript', normalizedVoiceTranscript],
    ['User-Provided Location', rawLocation],
    ['User Clarifications', rawClarify],
  ]);

  return {
    requestId: params.requestId,
    normalizedText,
    normalizedVoiceTranscript,
    combinedUserNarrative,
    locationHint: rawLocation.length > 0 ? rawLocation : undefined,
    clarifications: rawClarify.length > 0 ? rawClarify : undefined,
    modalities: collectModalities(normalizedText, normalizedVoiceTranscript, params.attachments),
    attachments: params.attachments,
    injectionAssessment: detectPromptInjection(combinedUserNarrative),
    isSyntheticDemo: params.request.isSyntheticDemo,
    contentFingerprint: computeSimpleDigest(combinedUserNarrative),
  };
}
