import type {
  NormalizedTriageInput,
  VerifiedAttachment,
} from '@/domain/models/normalized-triage-input';
import { createVerifiedActionPlan } from '@/domain/policies/action-policy';
import {
  verifyHazardAndCivicRules,
  verifyMedicationCombinationRules,
} from '@/domain/policies/clinical-hazard-rules';
import { detectImmediateRedFlags } from '@/domain/policies/emergency-prescreen';
import { assessTriageRisk } from '@/domain/policies/risk-assessment';
import { normalizeTriageInput } from '@/domain/services/normalize-input';
import { AppError } from '@/shared/errors/app-error';
import {
  decodeAndVerifyAttachmentSignature,
  type SupportedMimeType,
} from '@/shared/validation/file-signature';
import { TriageRequestSchema } from '@/shared/validation/triage-input-schema';
import type { GeminiExtraction } from '@/shared/validation/triage-output-schema';
import {
  VerifiedActionPlanSchema,
  type EvidenceRecord,
  type VerifiedActionPlan,
} from '@/shared/validation/triage-plan-schema';
import type { ExternalVerifierPort } from '../ports/external-verifier';
import type { TriageExtractorPort } from '../ports/triage-extractor';

function validateAndDecodeAttachments(
  rawAttachments: readonly {
    readonly id: string;
    readonly fileName: string;
    readonly mimeType: SupportedMimeType;
    readonly base64Data: string;
  }[],
): VerifiedAttachment[] {
  return rawAttachments.map((att) => {
    const verification = decodeAndVerifyAttachmentSignature(att.base64Data, att.mimeType);
    if (!verification.valid) {
      throw new AppError({
        code: 'UNSUPPORTED_MEDIA',
        httpStatus: 400,
        userMessage: `Attachment "${att.fileName}" failed security validation: ${verification.reason}`,
        recoveryGuidance:
          'Upload a valid PNG, JPEG, WEBP, PDF, WAV, MP3, OGG, or WEBM file under 4 MB.',
        retryable: false,
      });
    }
    return {
      id: att.id,
      fileName: att.fileName,
      mimeType: att.mimeType,
      bytes: verification.bytes,
      base64Data: att.base64Data.trim(),
    };
  });
}

function parseAndNormalize(rawBody: unknown, requestId: string): NormalizedTriageInput {
  const parsedRequest = TriageRequestSchema.safeParse(rawBody);
  if (!parsedRequest.success) {
    throw new AppError({
      code: 'INVALID_INPUT',
      httpStatus: 400,
      userMessage: parsedRequest.error.issues[0]?.message ?? 'Invalid triage request payload.',
      recoveryGuidance:
        'Enter text, record voice input, or attach a supported file before submitting.',
      retryable: false,
    });
  }
  return normalizeTriageInput({
    request: parsedRequest.data,
    attachments: validateAndDecodeAttachments(parsedRequest.data.attachments),
    requestId,
  });
}

async function gatherVerificationEvidence(params: {
  readonly normalized: NormalizedTriageInput;
  readonly extraction: GeminiExtraction;
  readonly externalVerifier: ExternalVerifierPort;
  readonly signal?: AbortSignal;
}): Promise<EvidenceRecord[]> {
  const nowIso = new Date().toISOString();
  const ruleEvidence = [
    ...verifyMedicationCombinationRules(
      params.extraction.entities.medications,
      params.normalized.combinedUserNarrative,
      nowIso,
    ),
    ...verifyHazardAndCivicRules(
      params.extraction.claimsToVerify,
      params.normalized.combinedUserNarrative,
      nowIso,
    ),
  ];

  const locations = [
    ...params.extraction.entities.locations,
    ...(params.normalized.locationHint ? [params.normalized.locationHint] : []),
  ];

  const externalEvidence = await params.externalVerifier.verifyClaims({
    claims: params.extraction.claimsToVerify,
    medications: params.extraction.entities.medications,
    locations,
    nowIso,
    ...(params.signal ? { signal: params.signal } : {}),
  });

  return [...ruleEvidence, ...externalEvidence];
}

/** processTriageRequest exported symbol. */
export async function processTriageRequest(params: {
  readonly rawBody: unknown;
  readonly requestId: string;
  readonly extractor: TriageExtractorPort;
  readonly externalVerifier: ExternalVerifierPort;
  readonly signal?: AbortSignal;
}): Promise<VerifiedActionPlan> {
  const pipelineStart = Date.now();
  const normalized = parseAndNormalize(params.rawBody, params.requestId);
  const preScreen = detectImmediateRedFlags(normalized.combinedUserNarrative);
  const extractionResult = await params.extractor.extract(normalized, params.signal);

  const verifyStart = Date.now();
  const evidenceRecords = await gatherVerificationEvidence({
    normalized,
    extraction: extractionResult.extraction,
    externalVerifier: params.externalVerifier,
    ...(params.signal ? { signal: params.signal } : {}),
  });

  const riskAssessment = assessTriageRisk({
    preScreen,
    extraction: extractionResult.extraction,
    evidenceRecords,
  });

  const plan = createVerifiedActionPlan({
    normalized,
    preScreen,
    extraction: extractionResult.extraction,
    evidenceRecords,
    riskAssessment,
    modelUsed: extractionResult.modelUsed,
    isTestFixtureResponse: extractionResult.isTestFixtureResponse,
    latencyMs: {
      total: Date.now() - pipelineStart,
      extraction: extractionResult.latencyMs,
      verification: Date.now() - verifyStart,
    },
  });

  return VerifiedActionPlanSchema.parse(plan);
}
