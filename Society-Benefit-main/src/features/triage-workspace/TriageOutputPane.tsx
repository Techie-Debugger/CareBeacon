'use client';

import { AlertTriangle, ArrowRight } from 'lucide-react';
import { ActionPlanView } from '@/features/action-plan';
import type { TriageFormValues } from '@/features/input-capture';
import type { PublicErrorResponse } from '@/shared/errors/app-error';
import {
  VerifiedActionPlanSchema,
  type VerifiedActionPlan,
} from '@/shared/validation/triage-plan-schema';

/** WorkspaceState exported symbol. */
export type WorkspaceState =
  | { readonly status: 'idle' }
  | { readonly status: 'loading' }
  | { readonly status: 'success'; readonly plan: VerifiedActionPlan }
  | {
      readonly status: 'error';
      readonly message: string;
      readonly guidance: string;
      readonly retryable: boolean;
    };

function isErrorPayload(value: unknown): value is PublicErrorResponse['error'] {
  return (
    typeof value === 'object' &&
    value !== null &&
    'message' in value &&
    typeof value.message === 'string' &&
    'recoveryGuidance' in value &&
    typeof value.recoveryGuidance === 'string' &&
    'retryable' in value &&
    typeof value.retryable === 'boolean'
  );
}

function extractErrorState(json: unknown): WorkspaceState {
  if (typeof json === 'object' && json !== null && 'error' in json && isErrorPayload(json.error)) {
    return {
      status: 'error',
      message: json.error.message,
      guidance: json.error.recoveryGuidance,
      retryable: json.error.retryable,
    };
  }
  return {
    status: 'error',
    message: 'Unable to complete triage verification.',
    guidance: 'Please check your input and retry.',
    retryable: true,
  };
}

/** executeTriageRequest exported symbol. */
export async function executeTriageRequest(params: {
  readonly values: TriageFormValues;
  readonly clarifications?: string;
  readonly signal: AbortSignal;
}): Promise<WorkspaceState> {
  const response = await fetch('/api/triage', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: params.signal,
    body: JSON.stringify({
      rawText: params.values.rawText,
      voiceTranscript: params.values.voiceTranscript,
      ...(params.values.locationHint.trim().length > 0
        ? { locationHint: params.values.locationHint.trim() }
        : {}),
      attachments: params.values.attachments.map(({ id, fileName, mimeType, base64Data }) => ({
        id,
        fileName,
        mimeType,
        base64Data,
      })),
      ...(params.clarifications ? { clarifications: params.clarifications } : {}),
      isSyntheticDemo: params.values.isSyntheticDemo,
    }),
  });

  const json: unknown = await response.json();
  if (!response.ok) {
    return extractErrorState(json);
  }
  const parsed = VerifiedActionPlanSchema.safeParse(json);
  if (!parsed.success) {
    return {
      status: 'error',
      message: 'Server returned an unexpected triage plan format.',
      guidance: 'Please retry your request.',
      retryable: true,
    };
  }
  return { status: 'success', plan: parsed.data };
}

function IdleStateCard() {
  const steps = [
    '1. Input Capture & Signature Check',
    '2. Unicode & Safety Normalization',
    '3. Gemini Structured Extraction',
    '4. OpenFDA, NWS & Rule Verification',
    '5. Conservative Risk Classification',
    '6. Policy-Filtered Safe Actions',
  ];
  return (
    <section
      aria-labelledby="empty-state-heading"
      className="rounded-xl border border-slate-700 bg-slate-900 p-6"
    >
      <h2 id="empty-state-heading" className="text-lg font-bold text-slate-100">
        Verified Action Output Will Appear Here
      </h2>
      <p className="mt-2 text-sm text-slate-300">
        Submit messy real-world text, voice transcripts, or document/photo evidence on the left (or
        select a synthetic scenario) to run the 6-stage pipeline:
      </p>
      <ol className="mt-4 grid grid-cols-1 gap-2.5 text-sm sm:grid-cols-2">
        {steps.map((step) => (
          <li
            key={step}
            className="flex items-center gap-2 rounded-md border border-slate-700 bg-slate-950 px-3 py-2 font-medium text-slate-100"
          >
            <ArrowRight className="h-4 w-4 shrink-0 text-sky-400" aria-hidden="true" />
            <span>{step}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function ErrorAlertCard(props: {
  readonly message: string;
  readonly guidance: string;
  readonly retryable: boolean;
  readonly onRetry: () => void;
}) {
  return (
    <section
      role="alert"
      className="space-y-3 rounded-xl border-2 border-red-700 bg-rose-950/60 p-5 text-rose-200"
    >
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-300" aria-hidden="true" />
        <div className="space-y-1">
          <h2 className="text-base font-bold">{props.message}</h2>
          <p className="text-sm">{props.guidance}</p>
        </div>
      </div>
      {props.retryable && (
        <button
          type="button"
          onClick={props.onRetry}
          className="inline-flex min-h-10 items-center rounded-md bg-red-800 px-4 py-2 text-sm font-semibold text-white hover:bg-red-900"
        >
          Retry Verification
        </button>
      )}
    </section>
  );
}

/** TriageOutputPane exported symbol. */
export function TriageOutputPane(props: {
  readonly state: WorkspaceState;
  readonly onRetry: () => void;
  readonly onClarify: (clarifications: string) => void;
}) {
  if (props.state.status === 'idle') {
    return <IdleStateCard />;
  }
  if (props.state.status === 'loading') {
    return (
      <section
        aria-label="Processing triage request"
        className="rounded-xl border border-sky-700 bg-sky-950/60 p-6 text-sky-200"
      >
        <h2 className="text-lg font-bold">Processing &amp; Verifying Evidence...</h2>
        <p className="mt-2 text-sm">
          Extracting structured entities with Gemini and cross-checking safety rules and public data
          sources.
        </p>
      </section>
    );
  }
  if (props.state.status === 'error') {
    return (
      <ErrorAlertCard
        message={props.state.message}
        guidance={props.state.guidance}
        retryable={props.state.retryable}
        onRetry={props.onRetry}
      />
    );
  }
  return (
    <ActionPlanView
      key={props.state.plan.requestId}
      plan={props.state.plan}
      isLoading={false}
      onClarify={props.onClarify}
    />
  );
}
