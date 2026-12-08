import type {
  EmergencyCategory,
  EmergencyContact,
  EmergencyPreScreenResult,
} from '../models/normalized-triage-input';

interface RedFlagRule {
  readonly category: EmergencyCategory;
  readonly patterns: readonly RegExp[];
  readonly reason: string;
  readonly contact: EmergencyContact;
}

const CONTACT_911: EmergencyContact = {
  label: 'Emergency Services (Police / Fire / EMS)',
  number: '911',
  scope: 'US & Canada emergency dispatch (or local emergency equivalent)',
};

const CONTACT_988: EmergencyContact = {
  label: 'Suicide & Crisis Lifeline',
  number: '988',
  scope: 'US & Canada 24/7 confidential crisis support (call or text)',
};

const CONTACT_POISON: EmergencyContact = {
  label: 'Poison Control Center',
  number: '1-800-222-1222',
  scope: 'US 24/7 confidential poison and medication overdose guidance',
};

const RED_FLAG_RULES: readonly RedFlagRule[] = [
  {
    category: 'CARDIAC_OR_RESPIRATORY',
    patterns: [
      /\b(chest\s+pain|chest\s+tightness|crushing\s+chest|pressure\s+in\s+chest)\b/i,
      /\b(can'?t\s+breathe|unable\s+to\s+breathe|severe\s+shortness\s+of\s+breath|not\s+breathing|blue\s+lips)\b/i,
    ],
    reason: 'Potential acute cardiac or respiratory emergency reported.',
    contact: CONTACT_911,
  },
  {
    category: 'NEUROLOGICAL_STROKE',
    patterns: [
      /\b(facial\s+droop|face\s+drooping|slurred\s+speech|arm\s+weakness|sudden\s+numbness|unresponsive|seizure)\b/i,
    ],
    reason: 'Potential acute neurological or stroke warning signs reported.',
    contact: CONTACT_911,
  },
  {
    category: 'ANAPHYLAXIS_OR_AIRWAY',
    patterns: [
      /\b(throat\s+swelling|tongue\s+swelling|anaphylaxis|severe\s+allergic\s+reaction|epipen)\b/i,
      /\b(overdose|swallowed\s+poison|took\s+too\s+many\s+pills)\b/i,
    ],
    reason: 'Potential severe allergic reaction, airway compromise, or acute poisoning.',
    contact: CONTACT_POISON,
  },
  {
    category: 'SELF_HARM_CRISIS',
    patterns: [/\b(suicidal|kill\s+myself|end\s+my\s+life|want\s+to\s+die|self[- ]harm)\b/i],
    reason: 'Immediate mental health or self-harm crisis signal detected.',
    contact: CONTACT_988,
  },
  {
    category: 'ELECTRICAL_OR_GAS_HAZARD',
    patterns: [
      /\b(downed\s+power\s*line|sparking\s+wire|smell\s+gas|gas\s+leak|carbon\s+monoxide\s+alarm)\b/i,
    ],
    reason: 'Immediate life-safety utility, electrical, or toxic gas hazard reported.',
    contact: CONTACT_911,
  },
  {
    category: 'LIFE_SUPPORT_UTILITY_SHUTOFF',
    patterns: [
      /\b(oxygen\s+concentrator|ventilator|dialysis|life[- ]support)\b[\s\S]*\b(shut\s*off|disconnec|outage|no\s+power)\b/i,
      /\b(shut\s*off|disconnec|outage|no\s+power)\b[\s\S]*\b(oxygen\s+concentrator|ventilator|dialysis|life[- ]support)\b/i,
    ],
    reason: 'Power or utility disruption affecting home medical life-support equipment.',
    contact: CONTACT_911,
  },
  {
    category: 'FLOOD_OR_ENTRAPMENT',
    patterns: [
      /\b(trapped\s+in\s+(car|vehicle|flood)|rising\s+flood\s*water|swept\s+away|car\s+submerged)\b/i,
    ],
    reason: 'Active flood entrapment or severe transit life-safety hazard reported.',
    contact: CONTACT_911,
  },
];

/** detectImmediateRedFlags exported symbol. */
export function detectImmediateRedFlags(narrative: string): EmergencyPreScreenResult {
  const matchedCategories: EmergencyCategory[] = [];
  const reasons: string[] = [];
  const contactMap = new Map<string, EmergencyContact>();

  for (const rule of RED_FLAG_RULES) {
    if (rule.patterns.some((regex) => regex.test(narrative))) {
      matchedCategories.push(rule.category);
      reasons.push(rule.reason);
      contactMap.set(rule.contact.number, rule.contact);
    }
  }

  if (matchedCategories.includes('ANAPHYLAXIS_OR_AIRWAY')) {
    contactMap.set(CONTACT_911.number, CONTACT_911);
  }
  if (matchedCategories.includes('SELF_HARM_CRISIS')) {
    contactMap.set(CONTACT_911.number, CONTACT_911);
  }

  return {
    hasCriticalRedFlag: matchedCategories.length > 0,
    matchedCategories,
    reasons,
    recommendedContacts: [...contactMap.values()],
  };
}
