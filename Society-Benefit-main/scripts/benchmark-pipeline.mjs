import { performance } from 'node:perf_hooks';

// Benchmark pure domain & validation throughput across 200 realistic triage runs
// without external network jitter.
import { createVerifiedActionPlan } from '../src/domain/policies/action-policy.ts';
import {
  verifyHazardAndCivicRules,
  verifyMedicationCombinationRules,
} from '../src/domain/policies/clinical-hazard-rules.ts';
import { detectImmediateRedFlags } from '../src/domain/policies/emergency-prescreen.ts';
import { assessTriageRisk } from '../src/domain/policies/risk-assessment.ts';
import { normalizeTriageInput } from '../src/domain/services/normalize-input.ts';

const ITERATIONS = 200;
const sampleExtraction = {
  detectedDomains: ['medical', 'civic_utility'],
  primaryIntent: 'Verify polypharmacy interaction and urgent safety risk',
  situationSummary: 'Elderly patient on Warfarin and Ibuprofen with dizziness and chest tightness.',
  entities: {
    locations: ['Austin, TX'],
    medications: ['Warfarin 5mg', 'Ibuprofen 400mg'],
    symptoms: ['dizziness', 'chest tightness'],
    hazards: ['48-hour power shutoff'],
    deadlines: ['48 hours'],
    vulnerableGroups: ['elderly'],
  },
  claimsToVerify: [
    { id: 'c1', kind: 'medication', value: 'Warfarin' },
    { id: 'c2', kind: 'utility_notice', value: '48-hour shutoff' },
  ],
  ambiguitiesAndMissingInfo: ['Exact dose time unknown'],
  modelDraftActions: [
    {
      title: 'Hold additional NSAID doses until pharmacist review',
      rationale: 'Prevents cumulative bleeding risk.',
      category: 'verification_needed',
      requiresConfirmation: true,
    },
  ],
  promptInjectionSignals: { detected: false },
};

const memBefore = process.memoryUsage().heapUsed;
const start = performance.now();

for (let i = 0; i < ITERATIONS; i += 1) {
  const normalized = normalizeTriageInput({
    requestId: `bench-${String(i)}`,
    request: {
      rawText:
        'Mom took Warfarin 5mg and Ibuprofen 400mg, experiencing chest pain and 48-hour shutoff.',
      voiceTranscript: 'Started 20 minutes ago.',
      locationHint: 'Austin, TX',
      attachments: [],
      isSyntheticDemo: true,
    },
    attachments: [],
  });
  const preScreen = detectImmediateRedFlags(normalized.combinedUserNarrative);
  const nowIso = '2026-11-28T00:00:00.000Z';
  const evidenceRecords = [
    ...verifyMedicationCombinationRules(
      sampleExtraction.entities.medications,
      normalized.combinedUserNarrative,
      nowIso,
    ),
    ...verifyHazardAndCivicRules(
      sampleExtraction.claimsToVerify,
      normalized.combinedUserNarrative,
      nowIso,
    ),
  ];
  const riskAssessment = assessTriageRisk({
    preScreen,
    extraction: sampleExtraction,
    evidenceRecords,
  });
  createVerifiedActionPlan({
    normalized,
    preScreen,
    extraction: sampleExtraction,
    evidenceRecords,
    riskAssessment,
    modelUsed: 'benchmark-deterministic',
    isTestFixtureResponse: true,
    latencyMs: { total: 1, extraction: 0, verification: 1 },
  });
}

const totalMs = performance.now() - start;
const memAfter = process.memoryUsage().heapUsed;

console.log(
  JSON.stringify(
    {
      iterations: ITERATIONS,
      totalMs: Number(totalMs.toFixed(2)),
      avgPerRunMs: Number((totalMs / ITERATIONS).toFixed(4)),
      heapDeltaMB: Number(((memAfter - memBefore) / (1024 * 1024)).toFixed(2)),
    },
    null,
    2,
  ),
);
