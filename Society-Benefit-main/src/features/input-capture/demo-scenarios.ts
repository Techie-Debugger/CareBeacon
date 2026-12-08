/** DemoScenario exported symbol. */
export interface DemoScenario {
  readonly id: string;
  readonly label: string;
  readonly badge: string;
  readonly rawText: string;
  readonly voiceTranscript: string;
  readonly locationHint: string;
}

/** SYNTHETIC_DEMO_SCENARIOS exported symbol. */
export const SYNTHETIC_DEMO_SCENARIOS: readonly DemoScenario[] = [
  {
    id: 'medical-polypharmacy',
    label: 'Caregiver Medication & Symptom Note',
    badge: 'Medical + Safety',
    rawText:
      'Synthetic demo note: Mom (78) took Warfarin 5mg this morning and Ibuprofen 400mg + Tylenol Extra Strength for back pain. Now complaining of dizziness and chest tightness.',
    voiceTranscript: 'She started feeling lightheaded about 20 minutes ago.',
    locationHint: 'Austin, TX',
  },
  {
    id: 'weather-hazard',
    label: 'Flooded Road & Downed Power Line',
    badge: 'Weather + Transit',
    rawText:
      'Synthetic demo report: Water rising fast across the underpass near Congress Ave and there is a downed power line sparking on the shoulder. Cars are turning around.',
    voiceTranscript: '',
    locationHint: 'Austin, TX',
  },
  {
    id: 'civic-utility',
    label: '48-Hour Utility Shutoff + Oxygen Need',
    badge: 'Civic + Health',
    rawText:
      'Synthetic demo notice: Received a 48-hour electric disconnection notice for Thursday. Elderly resident at this address uses a home oxygen concentrator and temperatures are dropping below freezing.',
    voiceTranscript: '',
    locationHint: 'Chicago, IL',
  },
];
