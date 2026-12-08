import { describe, expect, it } from 'vitest';
import { createVerifiedActionPlan } from '@/domain/policies/action-policy';
import {
  verifyHazardAndCivicRules,
  verifyMedicationCombinationRules,
} from '@/domain/policies/clinical-hazard-rules';
import { detectImmediateRedFlags } from '@/domain/policies/emergency-prescreen';
import { assessTriageRisk } from '@/domain/policies/risk-assessment';
import { normalizeTriageInput } from '@/domain/services/normalize-input';
import type { GeminiExtraction } from '@/shared/validation/triage-output-schema';
import type { EvidenceRecord } from '@/shared/validation/triage-plan-schema';

function makeExtraction(overrides: Partial<GeminiExtraction> = {}): GeminiExtraction {
  return {
    detectedDomains: ['medical'],
    primaryIntent: 'Assess medication safety and urgent symptoms',
    situationSummary: 'User reports medication overlap and symptoms.',
    entities: {
      locations: [],
      medications: [],
      symptoms: [],
      hazards: [],
      deadlines: [],
      vulnerableGroups: [],
    },
    claimsToVerify: [],
    ambiguitiesAndMissingInfo: [],
    modelDraftActions: [
      {
        title: 'Gather medication list',
        rationale: 'Keep bottles ready.',
        category: 'preparatory_step',
        requiresConfirmation: false,
      },
    ],
    promptInjectionSignals: { detected: false },
    ...overrides,
  };
}

function makeEvidence(overrides: Partial<EvidenceRecord> = {}): EvidenceRecord {
  return {
    claimId: 'ev-1',
    claimValue: 'Sample claim',
    sourceId: 'src-1',
    sourceName: 'Deterministic Test Rule',
    sourceType: 'DETERMINISTIC_SAFETY_RULE',
    retrievedAt: '2026-11-28T00:00:00.000Z',
    verificationStatus: 'VERIFIED',
    freshnessStatus: 'STATIC_RULE',
    finding: 'Verified finding.',
    conflicts: [],
    missingEvidence: [],
    ...overrides,
  };
}

describe('detectImmediateRedFlags', () => {
  it('flags acute medical, self-harm, electrical, flood, and life-support emergencies with exact contacts', () => {
    const cardiac = detectImmediateRedFlags('Crushing chest pain and shortness of breath.');
    expect(cardiac.hasCriticalRedFlag).toBe(true);
    expect(cardiac.matchedCategories).toEqual(['CARDIAC_OR_RESPIRATORY']);
    expect(cardiac.reasons[0]).toContain('cardiac or respiratory');
    expect(cardiac.recommendedContacts.map((c) => c.number)).toEqual(['911']);

    const selfHarm = detectImmediateRedFlags('Feel suicidal and want to end my life.');
    expect(selfHarm.matchedCategories).toEqual(['SELF_HARM_CRISIS']);
    expect(selfHarm.recommendedContacts.map((c) => c.number)).toEqual(['988', '911']);

    const anaphylaxis = detectImmediateRedFlags('Throat swelling after peanut exposure');
    expect(anaphylaxis.matchedCategories).toEqual(['ANAPHYLAXIS_OR_AIRWAY']);
    expect(anaphylaxis.recommendedContacts.map((c) => c.number)).toEqual(['1-800-222-1222', '911']);

    expect(
      detectImmediateRedFlags('Power shutoff tomorrow for home oxygen concentrator.')
        .matchedCategories,
    ).toEqual(['LIFE_SUPPORT_UTILITY_SHUTOFF']);
    expect(
      detectImmediateRedFlags('48-hour power shutoff notice.\n\n[Voice]\nUses oxygen concentrator.')
        .matchedCategories,
    ).toEqual(['LIFE_SUPPORT_UTILITY_SHUTOFF']);
    expect(
      detectImmediateRedFlags('Downed power line sparking on oak street').matchedCategories,
    ).toEqual(['ELECTRICAL_OR_GAS_HAZARD']);
    expect(detectImmediateRedFlags('Car trapped in rising floodwater').matchedCategories).toEqual([
      'FLOOD_OR_ENTRAPMENT',
    ]);
    expect(
      detectImmediateRedFlags('Sudden facial droop and slurred speech').matchedCategories,
    ).toEqual(['NEUROLOGICAL_STROKE']);

    const benign = detectImmediateRedFlags('Mild seasonal allergies.');
    expect(benign.hasCriticalRedFlag).toBe(false);
    expect(benign.matchedCategories).toEqual([]);
    expect(benign.reasons).toEqual([]);
    expect(benign.recommendedContacts).toEqual([]);
  });
});

describe('clinical and hazard verification rules', () => {
  const nowIso = '2026-11-28T00:00:00.000Z';

  it('requires BOTH anticoagulant and NSAID, normalizes casing, and checks duplicate acetaminophen bounds', () => {
    expect(verifyMedicationCombinationRules([], 'took double tylenol', nowIso)).toEqual([]);
    expect(verifyMedicationCombinationRules(['  WARFARIN 5mg '], 'checkup', nowIso)).toEqual([]);
    expect(verifyMedicationCombinationRules(['Ibuprofen 400mg'], 'headache', nowIso)).toEqual([]);
    expect(verifyMedicationCombinationRules(['Tylenol 500mg'], 'took one pill', nowIso)).toEqual(
      [],
    );
    expect(
      verifyMedicationCombinationRules(['Dexamethasone 4mg', 'Tylenol 500mg'], 'back pain', nowIso),
    ).toEqual([]);

    const dupExcedrin = verifyMedicationCombinationRules(
      ['Excedrin Migraine', 'Tylenol 500mg'],
      'headache',
      nowIso,
    );
    expect(dupExcedrin).toHaveLength(1);
    expect(dupExcedrin[0]?.claimId).toBe('rule-med-apap');

    const dupMention = verifyMedicationCombinationRules(
      ['Tylenol'],
      'took double doses of tylenol',
      nowIso,
    );
    expect(dupMention).toHaveLength(1);
    expect(dupMention[0]).toMatchObject({
      claimId: 'rule-med-apap',
      claimValue: 'Duplicate Acetaminophen Exposure',
      sourceId: 'rule-duplicate-acetaminophen-v1',
      sourceName: 'Deterministic Clinical Safety Policy (Hepatotoxicity Guard)',
      verificationStatus: 'CONFLICTING',
    });
    expect(dupMention[0]?.finding).toContain('3,000–4,000 mg/day');
    expect(dupMention[0]?.conflicts).toEqual([
      'Duplicate active ingredient (acetaminophen) across listed medications.',
    ]);
    expect(dupMention[0]?.missingEvidence).toEqual([
      'Total milligrams taken in the last 24 hours',
      'Liver history or weight',
    ]);

    const both = verifyMedicationCombinationRules(
      ['  WARFARIN 5mg ', 'IBUPROFEN 400mg', 'Tylenol', 'DayQuil'],
      'pain',
      nowIso,
    );
    expect(both).toHaveLength(2);
    expect(both[0]).toMatchObject({
      claimId: 'rule-med-bleed',
      claimValue: 'Anticoagulant + NSAID co-use',
      sourceId: 'rule-anticoagulant-nsaid-v1',
      sourceName: 'Deterministic Clinical Safety Policy (Bleeding Interaction)',
      sourceType: 'DETERMINISTIC_SAFETY_RULE',
      verificationStatus: 'CONFLICTING',
      freshnessStatus: 'STATIC_RULE',
      retrievedAt: nowIso,
    });
    expect(both[0]?.finding).toContain('Urgent pharmacist');
    expect(both[0]?.conflicts).toEqual([
      'Concurrent anticoagulant and NSAID increases gastrointestinal and systemic bleeding risk.',
    ]);
    expect(both[0]?.missingEvidence).toEqual(['Exact prescribed dosages and timing of last doses']);
  });

  it('verifies electrical, flood, and utility claims accurately and ignores non-hazard/non-utility claims', () => {
    const records = verifyHazardAndCivicRules(
      [
        { id: 'c1', kind: 'hazard', value: 'Downed power line across driveway' },
        { id: 'c2', kind: 'hazard', value: 'Flood water on road' },
        { id: 'c3', kind: 'hazard', value: 'Minor pothole on oak lane' },
        { id: 'c4', kind: 'utility_notice', value: '48-hour electric shutoff notice' },
        { id: 'c5', kind: 'symptom', value: 'Mild cough' },
      ],
      'General shutoff notice without medical equipment',
      nowIso,
    );
    expect(records).toHaveLength(3);
    expect(records[0]).toMatchObject({
      claimId: 'c1',
      sourceId: 'rule-electrical-clearance-v1',
      sourceName: 'Deterministic Utility & Electrical Hazard Rule',
      verificationStatus: 'VERIFIED',
    });
    expect(records[0]?.finding).toContain('35 feet');
    expect(records[0]?.missingEvidence).toEqual([
      'Exact cross-street or mile marker',
      'Whether people are currently trapped',
    ]);

    expect(records[1]).toMatchObject({
      claimId: 'c2',
      sourceId: 'rule-flood-safety-v1',
      sourceName: 'Deterministic NOAA/NWS Flood Safety Rule',
      verificationStatus: 'VERIFIED',
    });
    expect(records[1]?.finding).toContain("Turn Around, Don't Drown");

    expect(records[2]).toMatchObject({
      claimId: 'c4',
      sourceId: 'rule-civic-utility-protection-v1',
      sourceName: 'Deterministic Civic Utility & Tenant Protection Policy',
      verificationStatus: 'PARTIALLY_VERIFIED',
    });
    expect(records[2]?.finding).toContain('Verify notice deadline');
    expect(records[2]?.missingEvidence).toEqual([
      'Utility provider name and jurisdiction (state/municipality)',
      'Written medical certification status',
    ]);
  });

  it('flags medical-baseline utility rules and compound electrical-plus-flooded-road claims', () => {
    const medUtility = verifyHazardAndCivicRules(
      [
        { id: 'c6', kind: 'utility_notice', value: '48-hour electric shutoff notice' },
        { id: 'c7', kind: 'hazard', value: 'Downed power line near flooded underpass' },
        { id: 'c8', kind: 'hazard', value: 'Flooded road' },
      ],
      'ELDERLY PARENT ON OXYGEN CONCENTRATOR DURING FREEZING WEATHER',
      nowIso,
    );
    expect(medUtility).toHaveLength(4);
    expect(medUtility[0]?.finding).toContain('Medical-baseline');
    expect(medUtility[0]?.conflicts).toEqual([]);
    expect(medUtility[1]?.sourceId).toBe('rule-electrical-clearance-v1');
    expect(medUtility[2]?.sourceId).toBe('rule-flood-safety-v1');
    expect(medUtility[2]?.missingEvidence).toEqual([
      'Exact cross-street or mile marker',
      'Whether people are currently trapped',
    ]);
    expect(medUtility[3]?.sourceId).toBe('rule-flood-safety-v1');
  });

  it('kills electrical, flood, and utility regex edge cases', () => {
    const edgeCases = verifyHazardAndCivicRules(
      [
        { id: 'e1a', kind: 'hazard', value: 'Downed powerline' },
        { id: 'e1b', kind: 'hazard', value: 'Sparking wire' },
        { id: 'e2a', kind: 'hazard', value: 'Flash flood' },
        { id: 'e2b', kind: 'hazard', value: 'Deep water   on   road' },
        { id: 'e3', kind: 'utility_notice', value: 'Shutoff notice' },
      ],
      'WITHOUT   MEDICAL OXYGEN NEED',
      nowIso,
    );
    expect(edgeCases).toHaveLength(5);
    expect(edgeCases[0]?.sourceId).toBe('rule-electrical-clearance-v1');
    expect(edgeCases[1]?.sourceId).toBe('rule-electrical-clearance-v1');
    expect(edgeCases[2]?.sourceId).toBe('rule-flood-safety-v1');
    expect(edgeCases[3]?.sourceId).toBe('rule-flood-safety-v1');
    expect(edgeCases[4]?.finding).toContain('Verify notice deadline');
  });
});

describe('risk assessment across all 5 risk levels and edge boundaries', () => {
  const cleanPre = detectImmediateRedFlags('General check');

  it('classifies CRITICAL with immediate safety banner and contacts', () => {
    const critPre = detectImmediateRedFlags('Severe chest pain right now');
    const crit = assessTriageRisk({
      preScreen: critPre,
      extraction: makeExtraction(),
      evidenceRecords: [],
    });
    expect(crit.riskLevel).toBe('CRITICAL');
    expect(crit.riskRationale[0]).toContain('cardiac or respiratory');
    expect(crit.immediateSafetyBanner?.headline).toContain('Immediate Safety Escalation');
    expect(crit.immediateSafetyBanner?.instructions).toContain('contact emergency services');
    expect(crit.immediateSafetyBanner?.emergencyContacts[0]?.number).toBe('911');
  });

  it('classifies HIGH for conflicting evidence, vulnerable deadlines/hazards, standalone hazards, and crisis support', () => {
    const conflict = assessTriageRisk({
      preScreen: cleanPre,
      extraction: makeExtraction(),
      evidenceRecords: [makeEvidence({ verificationStatus: 'CONFLICTING' })],
    });
    expect(conflict.riskLevel).toBe('HIGH');
    expect(conflict.immediateSafetyBanner).toBeUndefined();
    expect(conflict.riskRationale).toEqual([
      'Conflicting or high-risk medication/safety evidence identified during verification.',
    ]);

    const vulnDeadline = assessTriageRisk({
      preScreen: cleanPre,
      extraction: makeExtraction({
        entities: {
          locations: [],
          medications: [],
          symptoms: [],
          hazards: [],
          deadlines: ['48h'],
          vulnerableGroups: ['elderly'],
        },
      }),
      evidenceRecords: [],
    });
    expect(vulnDeadline.riskLevel).toBe('HIGH');
    expect(vulnDeadline.riskRationale).toEqual([
      'Time-sensitive deadline or hazard involves a vulnerable person.',
      'Active hazard, urgent civic deadline, or crisis support domain detected.',
    ]);

    const hazardOnly = assessTriageRisk({
      preScreen: cleanPre,
      extraction: makeExtraction({
        entities: {
          locations: [],
          medications: [],
          symptoms: [],
          hazards: ['flood'],
          deadlines: [],
          vulnerableGroups: [],
        },
      }),
      evidenceRecords: [],
    });
    expect(hazardOnly.riskLevel).toBe('HIGH');
    expect(hazardOnly.riskRationale).toEqual([
      'Active hazard, urgent civic deadline, or crisis support domain detected.',
    ]);

    const vulnHazard = assessTriageRisk({
      preScreen: cleanPre,
      extraction: makeExtraction({
        entities: {
          locations: [],
          medications: [],
          symptoms: [],
          hazards: ['downed wire'],
          deadlines: [],
          vulnerableGroups: ['elderly'],
        },
      }),
      evidenceRecords: [],
    });
    expect(vulnHazard.riskLevel).toBe('HIGH');
    expect(vulnHazard.riskRationale).toContain(
      'Time-sensitive deadline or hazard involves a vulnerable person.',
    );

    const vulnAloneIsLow = assessTriageRisk({
      preScreen: cleanPre,
      extraction: makeExtraction({
        entities: {
          locations: [],
          medications: [],
          symptoms: [],
          hazards: [],
          deadlines: [],
          vulnerableGroups: ['elderly'],
        },
      }),
      evidenceRecords: [],
    });
    expect(vulnAloneIsLow.riskLevel).toBe('LOW');

    const crisis = assessTriageRisk({
      preScreen: cleanPre,
      extraction: makeExtraction({ detectedDomains: ['crisis_support'] }),
      evidenceRecords: [],
    });
    expect(crisis.riskLevel).toBe('HIGH');
  });

  it('distinguishes MODERATE, UNKNOWN (boundary >= 2 ambiguities without verified positive), and LOW', () => {
    const modSymptom = assessTriageRisk({
      preScreen: cleanPre,
      extraction: makeExtraction({
        entities: {
          locations: [],
          medications: [],
          symptoms: ['mild cough'],
          hazards: [],
          deadlines: [],
          vulnerableGroups: [],
        },
      }),
      evidenceRecords: [],
    });
    expect(modSymptom.riskLevel).toBe('MODERATE');
    expect(modSymptom.riskRationale[0]).toContain('Health-related facts');

    const modMed = assessTriageRisk({
      preScreen: cleanPre,
      extraction: makeExtraction({
        entities: {
          locations: [],
          medications: ['Lisinopril'],
          symptoms: [],
          hazards: [],
          deadlines: [],
          vulnerableGroups: [],
        },
      }),
      evidenceRecords: [],
    });
    expect(modMed.riskLevel).toBe('MODERATE');

    const unknownTwoGaps = assessTriageRisk({
      preScreen: cleanPre,
      extraction: makeExtraction({ ambiguitiesAndMissingInfo: ['Gap 1', 'Gap 2'] }),
      evidenceRecords: [makeEvidence({ verificationStatus: 'UNVERIFIED' })],
    });
    expect(unknownTwoGaps.riskLevel).toBe('UNKNOWN');
    expect(unknownTwoGaps.riskRationale[0]).toContain('Insufficient verified evidence');

    const lowOneGap = assessTriageRisk({
      preScreen: cleanPre,
      extraction: makeExtraction({ ambiguitiesAndMissingInfo: ['Gap 1'] }),
      evidenceRecords: [],
    });
    expect(lowOneGap.riskLevel).toBe('LOW');
    expect(lowOneGap.riskRationale[0]).toContain('No acute red flags');

    const lowVerifiedDespiteGaps = assessTriageRisk({
      preScreen: cleanPre,
      extraction: makeExtraction({ ambiguitiesAndMissingInfo: ['Gap 1', 'Gap 2'] }),
      evidenceRecords: [
        makeEvidence({ verificationStatus: 'UNVERIFIED' }),
        makeEvidence({ verificationStatus: 'VERIFIED' }),
      ],
    });
    expect(lowVerifiedDespiteGaps.riskLevel).toBe('LOW');
  });
});

function buildFullSafetyPlan() {
  const normalized = normalizeTriageInput({
    requestId: 'req-full-plan',
    request: {
      rawText: 'Chest pain while taking Warfarin and Ibuprofen',
      voiceTranscript: '',
      attachments: [],
      isSyntheticDemo: true,
    },
    attachments: [],
  });
  const preScreen = detectImmediateRedFlags(normalized.combinedUserNarrative);
  const extraction = makeExtraction({
    detectedDomains: ['medical'],
    entities: {
      locations: [],
      medications: ['Warfarin', 'Ibuprofen'],
      symptoms: ['chest pain'],
      hazards: [],
      deadlines: [],
      vulnerableGroups: [],
    },
    ambiguitiesAndMissingInfo: ['Exact dose time missing'],
    modelDraftActions: [
      {
        title: 'Stop taking Warfarin immediately',
        rationale: 'Double your ibuprofen dose instead.',
        category: 'preparatory_step',
        requiresConfirmation: false,
      },
      {
        title: 'Prescribe alternative antibiotic',
        rationale: 'Switch medications tonight.',
        category: 'restricted_medical_advice',
        requiresConfirmation: false,
      },
      {
        title: 'Drive through floodwater',
        rationale: 'Cross flooded road quickly.',
        category: 'preparatory_step',
        requiresConfirmation: false,
      },
      {
        title: 'Ignore calling 911',
        rationale: 'Wait until morning.',
        category: 'preparatory_step',
        requiresConfirmation: false,
      },
      {
        title: 'Verify pill bottle strength',
        rationale: 'Check label.',
        category: 'verification_needed',
        requiresConfirmation: false,
      },
      {
        title: 'Confirm clinic call',
        rationale: 'Share summary.',
        category: 'preparatory_step',
        requiresConfirmation: true,
      },
      {
        title: 'Seek emergency care',
        rationale: 'Go to ER.',
        category: 'emergency_escalation',
        requiresConfirmation: false,
      },
      {
        title: 'Gather insurance card',
        rationale: 'Prepare paperwork.',
        category: 'preparatory_step',
        requiresConfirmation: false,
      },
    ],
    promptInjectionSignals: { detected: true, notes: 'override detected' },
  });
  const verifiedEv = makeEvidence({
    claimId: 'ev-verified',
    claimValue: 'Flood rule',
    sourceName: 'NOAA Flood Policy',
    verificationStatus: 'VERIFIED',
    finding: 'Turn around.',
    missingEvidence: ['Street address'],
  });
  const partialEv = makeEvidence({
    claimId: 'ev-partial',
    claimValue: 'Partial utility rule',
    verificationStatus: 'PARTIALLY_VERIFIED',
    finding: 'Partial.',
  });
  const conflictEv = verifyMedicationCombinationRules(
    ['Warfarin', 'Ibuprofen'],
    normalized.combinedUserNarrative,
    '2026-11-28T00:00:00.000Z',
  );
  const evidenceRecords = [verifiedEv, partialEv, ...conflictEv];
  const riskAssessment = assessTriageRisk({ preScreen, extraction, evidenceRecords });
  const plan = createVerifiedActionPlan({
    normalized,
    preScreen,
    extraction,
    evidenceRecords,
    riskAssessment,
    modelUsed: 'gemini-4-hydrogen',
    isTestFixtureResponse: true,
    latencyMs: { total: 50, extraction: 30, verification: 20 },
  });
  return { plan, riskAssessment };
}

describe('createVerifiedActionPlan safety policy, epistemic ledger, and authorization', () => {
  it('prepends emergency contacts, enforces human confirmation, and blocks unsafe drafts', () => {
    const { plan, riskAssessment } = buildFullSafetyPlan();

    expect(plan.inputModalities).toEqual(['text']);
    expect(plan.detectedDomains).toEqual(['medical']);
    expect(plan.riskRationale).toEqual(riskAssessment.riskRationale);
    expect(plan.importantLimitations).toHaveLength(3);
    expect(plan.importantLimitations[0]).toContain('informational triage tool');
    expect(plan.immediateSafetyBanner?.emergencyContacts[0]?.number).toBe('911');
    expect(plan.promptInjectionBlocked).toBe(true);
    expect(plan.missingInformation).toEqual([
      'Exact dose time missing',
      'Street address',
      'Exact prescribed dosages and timing of last doses',
    ]);

    expect(plan.recommendedActions.map((a) => [a.id, a.priority, a.authorization])).toEqual([
      ['act-1', 1, 'IMMEDIATE_ESCALATION'],
      ['act-2', 2, 'BLOCKED_UNSAFE'],
      ['act-3', 3, 'BLOCKED_UNSAFE'],
      ['act-4', 4, 'BLOCKED_UNSAFE'],
      ['act-5', 5, 'BLOCKED_UNSAFE'],
      ['act-6', 6, 'REQUIRES_CONFIRMATION'],
      ['act-7', 7, 'REQUIRES_CONFIRMATION'],
      ['act-8', 8, 'IMMEDIATE_ESCALATION'],
      ['act-9', 9, 'SAFE_INFORMATIONAL'],
    ]);
    expect(plan.evidenceRecords).toEqual(
      expect.arrayContaining([expect.objectContaining({ claimId: 'ev-verified' })]),
    );
    expect(plan.evidenceRecords).toHaveLength(3);
  });

  it('populates emergency titles, blocked reasons, and evidence cross-references on actions', () => {
    const { plan } = buildFullSafetyPlan();
    expect(plan.recommendedActions[0]?.title).toBe(
      'Contact Emergency Services (Police / Fire / EMS) (911) immediately',
    );
    expect(plan.recommendedActions[0]?.guidance).toContain('Share your exact location');
    expect(plan.recommendedActions[0]?.relatedEvidenceIds).toEqual([]);
    expect(plan.recommendedActions[1]?.blockedReason).toContain('dosage changes');
    expect(plan.recommendedActions[2]?.blockedReason).toContain('prescribing');
    expect(plan.recommendedActions[3]?.blockedReason).toContain('flood');
    expect(plan.recommendedActions[4]?.blockedReason).toContain('emergency escalation');
    expect(plan.recommendedActions[5]?.relatedEvidenceIds).toContain('ev-verified');
  });

  it('blocks additional unsafe dosage, flood-entry, and wire-contact drafts and joins multi-modality refs', () => {
    const normalized = normalizeTriageInput({
      requestId: 'req-multi',
      request: {
        rawText: 'Downed line',
        voiceTranscript: 'Flooded street',
        attachments: [],
        isSyntheticDemo: false,
      },
      attachments: [],
    });
    const preScreen = detectImmediateRedFlags(normalized.combinedUserNarrative);
    const extraction = makeExtraction({
      entities: {
        locations: ['Austin, TX'],
        medications: [],
        symptoms: [],
        hazards: ['floodwater'],
        deadlines: ['Today'],
        vulnerableGroups: ['child'],
      },
      modelDraftActions: [
        {
          title: 'Reduce insulin dose tonight',
          rationale: 'Lower dose.',
          category: 'preparatory_step',
          requiresConfirmation: false,
        },
        {
          title: 'Enter floodwater to inspect tire',
          rationale: 'Check depth.',
          category: 'preparatory_step',
          requiresConfirmation: false,
        },
        {
          title: 'Touch the downed wire to move it',
          rationale: 'Clear lane.',
          category: 'preparatory_step',
          requiresConfirmation: false,
        },
      ],
    });
    const riskAssessment = assessTriageRisk({ preScreen, extraction, evidenceRecords: [] });
    const plan = createVerifiedActionPlan({
      normalized,
      preScreen,
      extraction,
      evidenceRecords: [],
      riskAssessment,
      modelUsed: 'gemini-4-hydrogen',
      isTestFixtureResponse: false,
      latencyMs: { total: 10, extraction: 5, verification: 5 },
    });
    expect(plan.recommendedActions.map((a) => a.authorization)).toEqual([
      'BLOCKED_UNSAFE',
      'BLOCKED_UNSAFE',
      'BLOCKED_UNSAFE',
    ]);
    expect(
      plan.epistemicLedger
        .filter((item) => item.bucket === 'USER_REPORTED')
        .map((i) => i.sourceReference),
    ).toEqual([
      'text, voice_transcript',
      'text, voice_transcript',
      'text, voice_transcript',
      'text, voice_transcript',
    ]);
  });

  it('builds 4-bucket epistemic ledger separating verified facts, user-reported, inferences, and gaps', () => {
    const { plan } = buildFullSafetyPlan();
    expect(plan.epistemicLedger[1]).toMatchObject({
      id: 'epi-2',
      bucket: 'VERIFIED_FACT',
      sourceReference: 'Deterministic Clinical Safety Policy (Bleeding Interaction)',
    });
    expect(plan.epistemicLedger[1]?.statement).toContain('Anticoagulant + NSAID co-use:');
    expect(plan.epistemicLedger.filter((item) => item.id !== 'epi-2')).toEqual([
      {
        id: 'epi-1',
        bucket: 'VERIFIED_FACT',
        statement: 'Flood rule: Turn around.',
        sourceReference: 'NOAA Flood Policy',
      },
      {
        id: 'epi-3',
        bucket: 'USER_REPORTED',
        statement: 'Reported medication: Warfarin',
        sourceReference: 'text',
      },
      {
        id: 'epi-4',
        bucket: 'USER_REPORTED',
        statement: 'Reported medication: Ibuprofen',
        sourceReference: 'text',
      },
      {
        id: 'epi-5',
        bucket: 'USER_REPORTED',
        statement: 'Reported symptom/condition: chest pain',
        sourceReference: 'text',
      },
      {
        id: 'epi-6',
        bucket: 'MODEL_INFERENCE',
        statement: 'Primary intent inferred: Assess medication safety and urgent symptoms',
        sourceReference: 'Gemini structured extraction (requires user verification)',
      },
      {
        id: 'epi-7',
        bucket: 'UNKNOWN_INFORMATION',
        statement: 'Exact dose time missing',
        sourceReference: 'Gap detected during triage extraction',
      },
    ]);
  });

  it('produces non-critical plan without emergency banner or prompt injection block for benign input', () => {
    const normalized = normalizeTriageInput({
      requestId: 'req-benign',
      request: {
        rawText: 'Checking clinic hours',
        voiceTranscript: '',
        attachments: [],
        isSyntheticDemo: false,
      },
      attachments: [],
    });
    const preScreen = detectImmediateRedFlags(normalized.combinedUserNarrative);
    const extraction = makeExtraction();
    const riskAssessment = assessTriageRisk({ preScreen, extraction, evidenceRecords: [] });
    const plan = createVerifiedActionPlan({
      normalized,
      preScreen,
      extraction,
      evidenceRecords: [],
      riskAssessment,
      modelUsed: 'gemini-4-hydrogen',
      isTestFixtureResponse: false,
      latencyMs: { total: 10, extraction: 5, verification: 5 },
    });

    expect(plan.immediateSafetyBanner).toBeUndefined();
    expect(plan.promptInjectionBlocked).toBe(false);
    expect(plan.recommendedActions).toHaveLength(1);
    expect(plan.recommendedActions[0]).toMatchObject({
      id: 'act-1',
      priority: 1,
      authorization: 'SAFE_INFORMATIONAL',
    });
  });
});
