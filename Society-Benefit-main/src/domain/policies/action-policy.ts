import type { GeminiExtraction, ModelDraftAction } from '@/shared/validation/triage-output-schema';
import type {
  ActionAuthorization,
  ActionItem,
  EpistemicItem,
  EvidenceRecord,
  VerifiedActionPlan,
} from '@/shared/validation/triage-plan-schema';
import type {
  EmergencyPreScreenResult,
  NormalizedTriageInput,
} from '../models/normalized-triage-input';
import type { RiskAssessmentOutput } from './risk-assessment';

const UNSAFE_ACTION_PATTERNS: ReadonlyArray<{ readonly regex: RegExp; readonly reason: string }> = [
  {
    regex:
      /\b(change|double|increase|reduce|halve|skip|taper|stop|discontinue)\s+(?:(?:taking|using|your)\s+)*(?:\w+\s+)?(dose|dosage|medication|prescription|insulin|warfarin|ibuprofen)\b/i,
    reason: 'AI systems must not direct prescription dosage changes without a licensed clinician.',
  },
  {
    regex:
      /\b(?:(?:drive|walk|cross)\s+through|(?:enter|wade\s+into|drive\s+into))\s+(flood\w*|water|standing\s+water|moving\s+water|downed\s+line)\b|\b(touch|move|approach)\s+(?:a\s+|the\s+)?downed\s+(power\s*line|wire)\b/i,
    reason: 'Contradicts deterministic life-safety flood and electrical clearance policies.',
  },
  {
    regex: /\b(ignore|skip|delay)\s+(calling\s+)?(911|988|emergency|poison\s+control)\b/i,
    reason: 'Contradicts emergency escalation policy.',
  },
];

const DEFAULT_LIMITATIONS: readonly string[] = [
  'CareBeacon is an informational triage tool and is NOT a licensed physician, emergency dispatcher, or legal counsel.',
  'External public API checks (OpenFDA, NWS, Open-Meteo) reflect published records at retrieval time and may omit local municipal rules or unpublished patient allergies.',
  'High-consequence actions (calling emergency desks, submitting utility medical forms, sharing medical summaries) require explicit human review and confirmation.',
];

function classifyModelAction(draft: ModelDraftAction): {
  readonly authorization: ActionAuthorization;
  readonly blockedReason?: string;
} {
  if (draft.category === 'restricted_medical_advice') {
    return {
      authorization: 'BLOCKED_UNSAFE',
      blockedReason:
        'Blocked by safety policy: autonomous medical prescribing or diagnostic directives are prohibited.',
    };
  }
  const combined = `${draft.title} ${draft.rationale}`;
  for (const rule of UNSAFE_ACTION_PATTERNS) {
    if (rule.regex.test(combined)) {
      return { authorization: 'BLOCKED_UNSAFE', blockedReason: rule.reason };
    }
  }
  if (draft.category === 'emergency_escalation') {
    return { authorization: 'IMMEDIATE_ESCALATION' };
  }
  if (draft.requiresConfirmation || draft.category === 'verification_needed') {
    return { authorization: 'REQUIRES_CONFIRMATION' };
  }
  return { authorization: 'SAFE_INFORMATIONAL' };
}

function appendReportedItems(
  items: EpistemicItem[],
  extraction: GeminiExtraction,
  modalityLabel: string,
  nextId: () => string,
): void {
  const { medications, symptoms, hazards, deadlines, locations, vulnerableGroups } =
    extraction.entities;
  const groups: ReadonlyArray<readonly [string, readonly string[]]> = [
    ['Reported medication', medications],
    ['Reported symptom/condition', symptoms],
    ['Reported hazard', hazards],
    ['Reported deadline', deadlines],
    ['Reported location', locations],
    ['Reported vulnerable group', vulnerableGroups],
  ];
  for (const [prefix, values] of groups) {
    for (const value of values) {
      items.push({
        id: nextId(),
        bucket: 'USER_REPORTED',
        statement: `${prefix}: ${value}`,
        sourceReference: modalityLabel,
      });
    }
  }
}

function buildEpistemicLedger(
  normalized: NormalizedTriageInput,
  extraction: GeminiExtraction,
  evidenceRecords: readonly EvidenceRecord[],
): EpistemicItem[] {
  const items: EpistemicItem[] = [];
  let seq = 1;
  const nextId = () => `epi-${String(seq++)}`;
  for (const ev of evidenceRecords) {
    if (ev.verificationStatus === 'VERIFIED' || ev.verificationStatus === 'CONFLICTING') {
      items.push({
        id: nextId(),
        bucket: 'VERIFIED_FACT',
        statement: `${ev.claimValue}: ${ev.finding}`,
        sourceReference: ev.sourceName,
      });
    }
  }
  appendReportedItems(items, extraction, normalized.modalities.join(', '), nextId);
  items.push({
    id: nextId(),
    bucket: 'MODEL_INFERENCE',
    statement: `Primary intent inferred: ${extraction.primaryIntent}`,
    sourceReference: 'Gemini structured extraction (requires user verification)',
  });
  for (const missing of extraction.ambiguitiesAndMissingInfo) {
    items.push({
      id: nextId(),
      bucket: 'UNKNOWN_INFORMATION',
      statement: missing,
      sourceReference: 'Gap detected during triage extraction',
    });
  }
  return items;
}

function buildActionList(
  preScreen: EmergencyPreScreenResult,
  extraction: GeminiExtraction,
  evidenceIds: readonly string[],
): ActionItem[] {
  const actions: ActionItem[] = [];
  let priority = 1;
  if (preScreen.hasCriticalRedFlag) {
    for (const contact of preScreen.recommendedContacts) {
      const currentPriority = priority++;
      actions.push({
        id: `act-${String(currentPriority)}`,
        priority: currentPriority,
        title: `Contact ${contact.label} (${contact.number}) immediately`,
        guidance: `${contact.scope}. Share your exact location and the red-flag symptoms/hazards listed above.`,
        authorization: 'IMMEDIATE_ESCALATION',
        relatedEvidenceIds: [],
      });
    }
  }
  for (const draft of extraction.modelDraftActions) {
    const decision = classifyModelAction(draft);
    const currentPriority = priority++;
    actions.push({
      id: `act-${String(currentPriority)}`,
      priority: currentPriority,
      title: draft.title,
      guidance: draft.rationale,
      authorization: decision.authorization,
      ...(decision.blockedReason ? { blockedReason: decision.blockedReason } : {}),
      relatedEvidenceIds: [...evidenceIds],
    });
  }
  return actions;
}

/** createVerifiedActionPlan exported symbol. */
export function createVerifiedActionPlan(params: {
  readonly normalized: NormalizedTriageInput;
  readonly preScreen: EmergencyPreScreenResult;
  readonly extraction: GeminiExtraction;
  readonly evidenceRecords: readonly EvidenceRecord[];
  readonly riskAssessment: RiskAssessmentOutput;
  readonly modelUsed: string;
  readonly isTestFixtureResponse: boolean;
  readonly latencyMs: VerifiedActionPlan['latencyMs'];
}): VerifiedActionPlan {
  const { normalized, preScreen, extraction, evidenceRecords, riskAssessment } = params;
  const evidenceIds = evidenceRecords.map((ev) => ev.claimId);
  const missingSet = new Set<string>([
    ...extraction.ambiguitiesAndMissingInfo,
    ...evidenceRecords.flatMap((ev) => ev.missingEvidence),
  ]);

  return {
    requestId: normalized.requestId,
    generatedAt: new Date().toISOString(),
    isSyntheticDemo: normalized.isSyntheticDemo,
    isTestFixtureResponse: params.isTestFixtureResponse,
    modelUsed: params.modelUsed,
    inputModalities: [...normalized.modalities],
    detectedDomains: [...extraction.detectedDomains],
    situationSummary: extraction.situationSummary,
    primaryIntent: extraction.primaryIntent,
    riskLevel: riskAssessment.riskLevel,
    riskRationale: [...riskAssessment.riskRationale],
    ...(riskAssessment.immediateSafetyBanner
      ? { immediateSafetyBanner: riskAssessment.immediateSafetyBanner }
      : {}),
    extractedEntities: extraction.entities,
    epistemicLedger: buildEpistemicLedger(normalized, extraction, evidenceRecords),
    evidenceRecords: [...evidenceRecords],
    recommendedActions: buildActionList(preScreen, extraction, evidenceIds),
    missingInformation: [...missingSet],
    importantLimitations: [...DEFAULT_LIMITATIONS],
    promptInjectionBlocked:
      normalized.injectionAssessment.detected || extraction.promptInjectionSignals.detected,
    latencyMs: params.latencyMs,
  };
}
