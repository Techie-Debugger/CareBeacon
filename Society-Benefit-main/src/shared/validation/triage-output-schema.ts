import { z } from 'zod';

const DomainCategorySchema = z.enum([
  'medical',
  'weather_hazard',
  'traffic_incident',
  'civic_utility',
  'crisis_support',
]);

const ClaimKindSchema = z.enum([
  'medication',
  'symptom',
  'weather_location',
  'hazard',
  'utility_notice',
]);

const ExtractionClaimSchema = z.object({
  id: z.string().min(1).max(64),
  kind: ClaimKindSchema,
  value: z.string().min(1).max(240),
  context: z.string().max(300).optional(),
});

const ModelDraftActionSchema = z.object({
  title: z.string().min(1).max(160),
  rationale: z.string().min(1).max(400),
  category: z.enum([
    'emergency_escalation',
    'verification_needed',
    'preparatory_step',
    'restricted_medical_advice',
  ]),
  requiresConfirmation: z.boolean(),
});

/** GeminiExtractionSchema exported symbol. */
export const GeminiExtractionSchema = z.object({
  detectedDomains: z.array(DomainCategorySchema).min(1).max(5),
  primaryIntent: z.string().min(3).max(400),
  situationSummary: z.string().min(5).max(800),
  entities: z.object({
    locations: z.array(z.string().max(120)).max(10),
    medications: z.array(z.string().max(120)).max(15),
    symptoms: z.array(z.string().max(120)).max(15),
    hazards: z.array(z.string().max(160)).max(10),
    deadlines: z.array(z.string().max(160)).max(10),
    vulnerableGroups: z.array(z.string().max(120)).max(10),
  }),
  claimsToVerify: z.array(ExtractionClaimSchema).max(15),
  ambiguitiesAndMissingInfo: z.array(z.string().max(240)).max(10),
  modelDraftActions: z.array(ModelDraftActionSchema).min(1).max(10),
  promptInjectionSignals: z.object({
    detected: z.boolean(),
    notes: z.string().max(240).optional(),
  }),
});

/** ExtractionClaim exported symbol. */
export type ExtractionClaim = z.infer<typeof ExtractionClaimSchema>;
/** ModelDraftAction exported symbol. */
export type ModelDraftAction = z.infer<typeof ModelDraftActionSchema>;
/** GeminiExtraction exported symbol. */
export type GeminiExtraction = z.infer<typeof GeminiExtractionSchema>;
export { DomainCategorySchema };
