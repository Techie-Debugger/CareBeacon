'use client';

import { AlertOctagon, Loader2, ShieldCheck, X } from 'lucide-react';
import { useMemo } from 'react';
import { detectImmediateRedFlags } from '@/domain/policies/emergency-prescreen';
import { MAX_INPUT_TEXT_LENGTH } from '@/shared/validation/triage-input-schema';
import { SYNTHETIC_DEMO_SCENARIOS, type DemoScenario } from './demo-scenarios';

/** ScenarioSelector exported symbol. */
export function ScenarioSelector(props: { readonly onSelect: (scenario: DemoScenario) => void }) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-xs font-semibold tracking-wide text-slate-300 uppercase">
        Demonstration Scenarios (Synthetic Data)
      </legend>
      <div className="flex flex-wrap gap-2">
        {SYNTHETIC_DEMO_SCENARIOS.map((scenario) => (
          <button
            key={scenario.id}
            type="button"
            onClick={() => {
              props.onSelect(scenario);
            }}
            className="min-h-10 rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-left text-xs font-semibold text-slate-100 hover:border-blue-700 hover:bg-sky-950/60"
          >
            <span className="block text-[11px] font-medium text-sky-300">{scenario.badge}</span>
            <span>{scenario.label}</span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** LocalEmergencyNotice exported symbol. */
export function LocalEmergencyNotice(props: { readonly narrative: string }) {
  const preScreen = useMemo(() => detectImmediateRedFlags(props.narrative), [props.narrative]);
  if (!preScreen.hasCriticalRedFlag) {
    return null;
  }
  return (
    <div
      role="alert"
      className="rounded-lg border-2 border-red-700 bg-rose-950/60 p-3.5 text-rose-200"
    >
      <div className="flex items-start gap-2.5">
        <AlertOctagon className="mt-0.5 h-5 w-5 shrink-0 text-rose-300" aria-hidden="true" />
        <div className="space-y-1 text-sm">
          <p className="font-bold">Immediate Emergency Warning Detected</p>
          <p>{preScreen.reasons.join(' ')}</p>
          <p className="font-semibold">
            Do not wait for AI analysis if someone is in danger:{' '}
            {preScreen.recommendedContacts.map((c) => `${c.label}: ${c.number}`).join(' | ')}
          </p>
        </div>
      </div>
    </div>
  );
}

/** NarrativeTextField exported symbol. */
export function NarrativeTextField(props: {
  readonly rawText: string;
  readonly onChangeText: (next: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor="raw-narrative-input" className="text-sm font-semibold text-slate-100">
          Messy Notes, Notice Text, or Situation Description
        </label>
        <span className="text-xs text-slate-300">
          {props.rawText.length}/{MAX_INPUT_TEXT_LENGTH}
        </span>
      </div>
      <textarea
        id="raw-narrative-input"
        rows={5}
        maxLength={MAX_INPUT_TEXT_LENGTH}
        value={props.rawText}
        onChange={(e) => {
          props.onChangeText(e.target.value);
        }}
        placeholder="Example: Elderly parent took Warfarin and Ibuprofen, feeling dizzy... OR 48-hour power shutoff notice... OR flooded road near..."
        className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500"
      />
    </div>
  );
}

/** LocationHintField exported symbol. */
export function LocationHintField(props: {
  readonly locationHint: string;
  readonly onChangeLocation: (next: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor="location-hint-input" className="text-sm font-semibold text-slate-100">
        City / State or Area Context (Optional)
      </label>
      <input
        id="location-hint-input"
        type="text"
        maxLength={120}
        value={props.locationHint}
        onChange={(e) => {
          props.onChangeLocation(e.target.value);
        }}
        placeholder="e.g., Austin, TX"
        className="min-h-10 w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500"
      />
    </div>
  );
}

function SubmitActionButton(props: { readonly isLoading: boolean; readonly disabled: boolean }) {
  return (
    <button
      type="submit"
      disabled={props.isLoading || props.disabled}
      className="inline-flex min-h-11 items-center gap-2 rounded-md bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-600"
    >
      {props.isLoading ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          Verifying &amp; Assessing...
        </>
      ) : (
        <>
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          Analyze &amp; Verify Actions
        </>
      )}
    </button>
  );
}

/** TriageFormActions exported symbol. */
export function TriageFormActions(props: {
  readonly isLoading: boolean;
  readonly hasAnyContent: boolean;
  readonly hasLocation: boolean;
  readonly onCancel: () => void;
  readonly onReset: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3 pt-2">
      <SubmitActionButton isLoading={props.isLoading} disabled={!props.hasAnyContent} />
      {props.isLoading ? (
        <button
          type="button"
          onClick={props.onCancel}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-semibold text-slate-100 hover:bg-slate-800"
        >
          <X className="h-4 w-4" aria-hidden="true" />
          Cancel Request
        </button>
      ) : (
        <button
          type="button"
          onClick={props.onReset}
          disabled={!props.hasAnyContent && !props.hasLocation}
          className="inline-flex min-h-11 items-center rounded-md border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Clear Form
        </button>
      )}
    </div>
  );
}
