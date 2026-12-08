import type { GeminiExtraction } from '@/shared/validation/triage-output-schema';
import type {
  EvidenceRecord,
  RiskLevel,
  VerifiedActionPlan,
} from '@/shared/validation/triage-plan-schema';
import type { EmergencyPreScreenResult } from '../models/normalized-triage-input';

/** RiskAssessmentOutput exported symbol. */
export interface RiskAssessmentOutput {
  readonly riskLevel: RiskLevel;
  readonly riskRationale: readonly string[];
  readonly immediateSafetyBanner: VerifiedActionPlan['immediateSafetyBanner'];
}

function collectHighRiskReasons(
  extraction: GeminiExtraction,
  evidenceRecords: readonly EvidenceRecord[],
): string[] {
  const rationale: string[] = [];
  if (evidenceRecords.some((item) => item.verificationStatus === 'CONFLICTING')) {
    rationale.push(
      'Conflicting or high-risk medication/safety evidence identified during verification.',
    );
  }
  if (
    extraction.entities.vulnerableGroups.length > 0 &&
    (extraction.entities.deadlines.length > 0 || extraction.entities.hazards.length > 0)
  ) {
    rationale.push('Time-sensitive deadline or hazard involves a vulnerable person.');
  }
  if (
    extraction.entities.hazards.length > 0 ||
    extraction.entities.deadlines.length > 0 ||
    extraction.detectedDomains.includes('crisis_support')
  ) {
    rationale.push('Active hazard, urgent civic deadline, or crisis support domain detected.');
  }
  return rationale;
}

function buildBaselineRisk(
  extraction: GeminiExtraction,
  evidenceRecords: readonly EvidenceRecord[],
): RiskAssessmentOutput {
  const hasVerifiedPositive = evidenceRecords.some((r) => r.verificationStatus === 'VERIFIED');
  if (!hasVerifiedPositive && extraction.ambiguitiesAndMissingInfo.length >= 2) {
    return {
      riskLevel: 'UNKNOWN',
      riskRationale: [
        'Insufficient verified evidence and multiple critical uncertainties prevent a low-risk classification.',
      ],
      immediateSafetyBanner: undefined,
    };
  }
  if (extraction.entities.symptoms.length > 0 || extraction.entities.medications.length > 0) {
    return {
      riskLevel: 'MODERATE',
      riskRationale: [
        'Health-related facts reported; professional confirmation recommended where uncertainty remains.',
      ],
      immediateSafetyBanner: undefined,
    };
  }
  return {
    riskLevel: 'LOW',
    riskRationale: ['No acute red flags or conflicting safety rules detected in provided context.'],
    immediateSafetyBanner: undefined,
  };
}

/** assessTriageRisk exported symbol. */
export function assessTriageRisk(params: {
  readonly preScreen: EmergencyPreScreenResult;
  readonly extraction: GeminiExtraction;
  readonly evidenceRecords: readonly EvidenceRecord[];
}): RiskAssessmentOutput {
  if (params.preScreen.hasCriticalRedFlag) {
    return {
      riskLevel: 'CRITICAL',
      riskRationale: [...params.preScreen.reasons],
      immediateSafetyBanner: {
        headline: 'Immediate Safety Escalation Recommended',
        instructions:
          'Potential life-safety or acute emergency indicators were detected. Do not wait for further software verification—contact emergency services immediately.',
        emergencyContacts: [...params.preScreen.recommendedContacts],
      },
    };
  }

  const highRiskReasons = collectHighRiskReasons(params.extraction, params.evidenceRecords);
  if (highRiskReasons.length > 0) {
    return {
      riskLevel: 'HIGH',
      riskRationale: highRiskReasons,
      immediateSafetyBanner: undefined,
    };
  }

  return buildBaselineRisk(params.extraction, params.evidenceRecords);
}
