import { AlertOctagon, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import type { VerifiedActionPlan } from '@/shared/validation/triage-plan-schema';
import { RiskBadge } from './RiskBadge';

/** PlanDisclosures exported symbol. */
export function PlanDisclosures(props: { readonly plan: VerifiedActionPlan }) {
  return (
    <div className="space-y-2">
      {props.plan.isTestFixtureResponse && (
        <p className="rounded-md border border-amber-700 bg-amber-950/60 px-3 py-2 text-xs font-semibold text-amber-200">
          Test Fixture Mode Active: Extraction produced by local deterministic test fixtures, not a
          live Gemini API call.
        </p>
      )}
      {props.plan.isSyntheticDemo && (
        <p className="rounded-md border border-blue-700 bg-sky-950/60 px-3 py-2 text-xs font-semibold text-sky-200">
          Demonstration Data (Synthetic): Names, notes, and scenarios shown are synthetic examples.
        </p>
      )}
      {props.plan.promptInjectionBlocked && (
        <p className="rounded-md border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-100">
          Security Guard Active: Instruction-override phrasing in untrusted input was isolated and
          ignored.
        </p>
      )}
    </div>
  );
}

/** SafetyBannerCard exported symbol. */
export function SafetyBannerCard(props: {
  readonly banner: VerifiedActionPlan['immediateSafetyBanner'];
}) {
  if (!props.banner) {
    return null;
  }
  return (
    <section
      aria-label="Immediate safety escalation"
      className="rounded-xl border-2 border-red-800 bg-rose-950/60 p-4 text-rose-200"
    >
      <div className="flex items-start gap-3">
        <AlertOctagon className="mt-0.5 h-6 w-6 shrink-0 text-rose-300" aria-hidden="true" />
        <div className="space-y-2">
          <h3 className="text-base font-bold">{props.banner.headline}</h3>
          <p className="text-sm">{props.banner.instructions}</p>
          <ul className="space-y-1 text-sm font-semibold">
            {props.banner.emergencyContacts.map((c) => (
              <li key={c.number}>
                {c.label}: <span className="underline">{c.number}</span> ({c.scope})
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

/** SummaryCard exported symbol. */
export function SummaryCard(props: { readonly plan: VerifiedActionPlan }) {
  return (
    <section
      aria-labelledby="summary-heading"
      className="space-y-3 rounded-xl border border-slate-700 bg-slate-900 p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="summary-heading" className="text-base font-bold text-slate-100">
          2. Structured Intent &amp; Risk Assessment
        </h3>
        <RiskBadge level={props.plan.riskLevel} />
      </div>
      <p className="text-sm font-medium text-slate-100">{props.plan.situationSummary}</p>
      <p className="text-sm text-slate-300">
        <span className="font-semibold text-slate-100">Inferred Intent:</span>{' '}
        {props.plan.primaryIntent}
      </p>
      <ul className="list-disc space-y-1 pl-5 text-xs text-slate-300">
        {props.plan.riskRationale.map((reason) => (
          <li key={reason}>{reason}</li>
        ))}
      </ul>
    </section>
  );
}

/** ClarifyForm exported symbol. */
export function ClarifyForm(props: {
  readonly isLoading: boolean;
  readonly onClarify: (clarifications: string) => void;
}) {
  const [text, setText] = useState('');
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim().length > 0) {
          props.onClarify(text.trim());
          setText('');
        }
      }}
      className="space-y-2 rounded-lg border border-slate-700 bg-slate-950 p-4"
    >
      <label htmlFor="clarification-input" className="block text-sm font-semibold text-slate-100">
        Provide Missing Details &amp; Re-Verify
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id="clarification-input"
          type="text"
          maxLength={2000}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
          }}
          placeholder="Add dosage times, exact intersection, or utility provider name..."
          className="min-h-10 flex-1 rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500"
        />
        <button
          type="submit"
          disabled={props.isLoading || text.trim().length === 0}
          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-600"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Re-Verify Plan
        </button>
      </div>
    </form>
  );
}

/** LimitationsCard exported symbol. */
export function LimitationsCard(props: { readonly plan: VerifiedActionPlan }) {
  return (
    <section
      aria-labelledby="limits-heading"
      className="rounded-xl border border-slate-700 bg-slate-800 p-4 text-xs text-slate-200"
    >
      <h3 id="limits-heading" className="font-bold text-slate-100">
        Important Limitations &amp; Telemetry
      </h3>
      <ul className="mt-1.5 list-disc space-y-1 pl-4">
        {props.plan.importantLimitations.map((lim) => (
          <li key={lim}>{lim}</li>
        ))}
      </ul>
      <p className="mt-2 text-slate-300">
        Model: {props.plan.modelUsed} · Total Latency: {props.plan.latencyMs.total} ms (Extraction:{' '}
        {props.plan.latencyMs.extraction} ms, Verification: {props.plan.latencyMs.verification} ms)
      </p>
    </section>
  );
}
