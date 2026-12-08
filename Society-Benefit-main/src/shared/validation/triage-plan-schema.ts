import { z } from 'zod';
import { InputSourceModalitySchema } from './triage-input-schema';
import { DomainCategorySchema, GeminiExtractionSchema } from './triage-output-schema';

const RiskLevelSchema = z.enum(['CRITICAL', 'HIGH', 'MODERATE', 'LOW', 'UNKNOWN']);

const VerificationStatusSchema = z.enum([
  'VERIFIED',
  'PARTIALLY_VERIFIED',
  'CONFLICTING',
  'UNVERIFIED',
]);

const FreshnessStatusSchema = z.enum(['LIVE', 'RECENT', 'STALE', 'STATIC_RULE', 'UNAVAILABLE']);

const SourceTypeSchema = z.enum([
  'LIVE_PUBLIC_API',
  'DETERMINISTIC_SAFETY_RULE',
  'UNAVAILABLE_FALLBACK',
]);

const EvidenceRecordSchema = z.object({
  claimId: z.string(),
  claimValue: z.string(),
  sourceId: z.string(),
  sourceName: z.string(),
  sourceUrl: z.string().optional(),
  sourceType: SourceTypeSchema,
  retrievedAt: z.string(),
  verificationStatus: VerificationStatusSchema,
  freshnessStatus: FreshnessStatusSchema,
  finding: z.string(),
  conflicts: z.array(z.string()),
  missingEvidence: z.array(z.string()),
});

const EpistemicBucketSchema = z.enum([
  'VERIFIED_FACT',
  'USER_REPORTED',
  'MODEL_INFERENCE',
  'UNKNOWN_INFORMATION',
]);

const EpistemicItemSchema = z.object({
  id: z.string(),
  bucket: EpistemicBucketSchema,
  statement: z.string(),
  sourceReference: z.string(),
});

const ActionAuthorizationSchema = z.enum([
  'IMMEDIATE_ESCALATION',
  'REQUIRES_CONFIRMATION',
  'SAFE_INFORMATIONAL',
  'BLOCKED_UNSAFE',
]);

const ActionItemSchema = z.object({
  id: z.string(),
  priority: z.number().int().min(1).max(20),
  title: z.string(),
  guidance: z.string(),
  authorization: ActionAuthorizationSchema,
  blockedReason: z.string().optional(),
  relatedEvidenceIds: z.array(z.string()),
});

/** VerifiedActionPlanSchema exported symbol. */
export const VerifiedActionPlanSchema = z.object({
  requestId: z.string(),
  generatedAt: z.string(),
  isSyntheticDemo: z.boolean(),
  isTestFixtureResponse: z.boolean(),
  modelUsed: z.string(),
  inputModalities: z.array(InputSourceModalitySchema),
  detectedDomains: z.array(DomainCategorySchema),
  situationSummary: z.string(),
  primaryIntent: z.string(),
  riskLevel: RiskLevelSchema,
  riskRationale: z.array(z.string()),
  immediateSafetyBanner: z
    .object({
      headline: z.string(),
      instructions: z.string(),
      emergencyContacts: z.array(
        z.object({
          label: z.string(),
          number: z.string(),
          scope: z.string(),
        }),
      ),
    })
    .optional(),
  extractedEntities: GeminiExtractionSchema.shape.entities,
  epistemicLedger: z.array(EpistemicItemSchema),
  evidenceRecords: z.array(EvidenceRecordSchema),
  recommendedActions: z.array(ActionItemSchema),
  missingInformation: z.array(z.string()),
  importantLimitations: z.array(z.string()),
  promptInjectionBlocked: z.boolean(),
  latencyMs: z.object({
    total: z.number().nonnegative(),
    extraction: z.number().nonnegative(),
    verification: z.number().nonnegative(),
  }),
});

/** RiskLevel exported symbol. */
export type RiskLevel = z.infer<typeof RiskLevelSchema>;
/** EvidenceRecord exported symbol. */
export type EvidenceRecord = z.infer<typeof EvidenceRecordSchema>;
/** EpistemicItem exported symbol. */
export type EpistemicItem = z.infer<typeof EpistemicItemSchema>;
/** ActionAuthorization exported symbol. */
export type ActionAuthorization = z.infer<typeof ActionAuthorizationSchema>;
/** ActionItem exported symbol. */
export type ActionItem = z.infer<typeof ActionItemSchema>;
/** VerifiedActionPlan exported symbol. */
export type VerifiedActionPlan = z.infer<typeof VerifiedActionPlanSchema>;
