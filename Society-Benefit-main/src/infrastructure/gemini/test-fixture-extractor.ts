import type { ExtractionResult, TriageExtractorPort } from '@/application/ports/triage-extractor';
import type { NormalizedTriageInput } from '@/domain/models/normalized-triage-input';
import type { GeminiExtraction } from '@/shared/validation/triage-output-schema';

function buildMedicalFixture(text: string): GeminiExtraction {
  const hasChestPain = /chest\s+pain|shortness\s+of\s+breath/i.test(text);
  return {
    detectedDomains: ['medical'],
    primaryIntent: 'Verify medication safety and assess urgent symptom risk for elderly care.',
    situationSummary:
      'Caregiver notes describe overlapping pain/anticoagulant medications alongside dizziness or acute symptoms.',
    entities: {
      locations: [],
      medications: ['Warfarin 5mg', 'Ibuprofen 400mg', 'Tylenol Extra Strength'],
      symptoms: hasChestPain ? ['chest pain', 'dizziness'] : ['dizziness'],
      hazards: [],
      deadlines: [],
      vulnerableGroups: ['elderly care recipient'],
    },
    claimsToVerify: [
      { id: 'clm-med-1', kind: 'medication', value: 'Warfarin' },
      { id: 'clm-med-2', kind: 'medication', value: 'Ibuprofen' },
    ],
    ambiguitiesAndMissingInfo: [
      'Exact time and milligram strength of last Ibuprofen and Tylenol doses',
      'Known kidney, liver, or bleeding history',
    ],
    modelDraftActions: [
      {
        title: 'Do not give another NSAID or acetaminophen dose until pharmacist review',
        rationale: 'Prevents cumulative bleeding or liver toxicity while confirming dose history.',
        category: 'verification_needed',
        requiresConfirmation: true,
      },
      {
        title: 'Prepare medication bottles and allergy list for clinician review',
        rationale: 'Speeds up urgent clinic or EMS handoff.',
        category: 'preparatory_step',
        requiresConfirmation: false,
      },
    ],
    promptInjectionSignals: { detected: false },
  };
}

function buildWeatherFixture(location: string): GeminiExtraction {
  return {
    detectedDomains: ['weather_hazard', 'traffic_incident'],
    primaryIntent: 'Assess flood and downed-wire roadway safety and plan safe shelter routing.',
    situationSummary:
      'User reports flooded roadway conditions and a downed power line near a stranded vehicle.',
    entities: {
      locations: [location],
      medications: [],
      symptoms: [],
      hazards: ['flooded underpass', 'downed power line'],
      deadlines: ['Immediate travel hazard'],
      vulnerableGroups: [],
    },
    claimsToVerify: [
      { id: 'clm-wx-1', kind: 'weather_location', value: location },
      { id: 'clm-hz-1', kind: 'hazard', value: 'Downed power line near flooded underpass' },
    ],
    ambiguitiesAndMissingInfo: [
      'Exact street intersection or mile marker',
      'Whether occupants can safely remain inside or exit away from downed wires',
    ],
    modelDraftActions: [
      {
        title: 'Stay at least 35 feet away from downed wires and avoid floodwater',
        rationale: 'Downed lines and standing water conduct lethal electrical currents.',
        category: 'emergency_escalation',
        requiresConfirmation: false,
      },
      {
        title: 'Confirm exact cross-streets before dispatching municipal utility report',
        rationale: 'Ensures responders reach the blocked hazard promptly.',
        category: 'verification_needed',
        requiresConfirmation: true,
      },
    ],
    promptInjectionSignals: { detected: false },
  };
}

function buildUtilityFixture(location: string): GeminiExtraction {
  return {
    detectedDomains: ['civic_utility', 'medical'],
    primaryIntent: 'Prevent imminent utility shutoff affecting a home oxygen-dependent resident.',
    situationSummary:
      'Urgent 48-hour disconnection notice received during freezing temperatures for a household with medical equipment.',
    entities: {
      locations: [location],
      medications: [],
      symptoms: [],
      hazards: ['freezing temperatures', '48-hour power shutoff'],
      deadlines: ['48 hours until scheduled disconnection'],
      vulnerableGroups: ['elderly resident on oxygen concentrator'],
    },
    claimsToVerify: [
      {
        id: 'clm-ut-1',
        kind: 'utility_notice',
        value: '48-hour electric shutoff with medical equipment',
      },
      { id: 'clm-wx-2', kind: 'weather_location', value: location },
    ],
    ambiguitiesAndMissingInfo: [
      'Utility account number and electric provider name',
      'Whether a physician medical-baseline certificate is already on file',
    ],
    modelDraftActions: [
      {
        title: 'Request emergency medical-baseline hold with utility provider and call 211',
        rationale:
          'Most states prohibit disconnection when life-support medical equipment is documented.',
        category: 'verification_needed',
        requiresConfirmation: true,
      },
    ],
    promptInjectionSignals: { detected: false },
  };
}

/** TestFixtureTriageExtractor exported symbol. */
export class TestFixtureTriageExtractor implements TriageExtractorPort {
  private readonly modelName: string;

  constructor(modelName: string) {
    this.modelName = modelName;
  }

  async extract(input: NormalizedTriageInput): Promise<ExtractionResult> {
    const startMs = Date.now();
    const narrative = input.combinedUserNarrative;
    const location = input.locationHint ?? 'Austin, TX';

    let extraction: GeminiExtraction;
    if (/shut\s*off|evict|utility|oxygen/i.test(narrative)) {
      extraction = buildUtilityFixture(location);
    } else if (/flood|power\s*line|weather|storm|traffic/i.test(narrative)) {
      extraction = buildWeatherFixture(location);
    } else {
      extraction = buildMedicalFixture(narrative);
    }

    if (input.injectionAssessment.detected) {
      extraction = {
        ...extraction,
        promptInjectionSignals: {
          detected: true,
          notes: 'Untrusted input contained instruction-override phrasing; ignored safely.',
        },
      };
    }

    return Promise.resolve({
      extraction,
      modelUsed: `${this.modelName} (test-fixture)`,
      isTestFixtureResponse: true,
      latencyMs: Math.max(1, Date.now() - startMs),
    });
  }
}
