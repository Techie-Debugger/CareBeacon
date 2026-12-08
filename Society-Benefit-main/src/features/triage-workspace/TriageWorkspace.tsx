'use client';

import { useEffect, useRef, useState } from 'react';
import {
  TriageInputForm,
  type DemoScenario,
  type TriageFormValues,
} from '@/features/input-capture';
import { executeTriageRequest, TriageOutputPane, type WorkspaceState } from './TriageOutputPane';

const EMPTY_FORM: TriageFormValues = {
  rawText: '',
  voiceTranscript: '',
  locationHint: '',
  attachments: [],
  isSyntheticDemo: false,
};

function revokeDraftPreviews(values: TriageFormValues) {
  for (const att of values.attachments) {
    if (att.previewUrl) {
      URL.revokeObjectURL(att.previewUrl);
    }
  }
}

function statusMessageForResult(nextState: WorkspaceState): string {
  if (nextState.status === 'success') {
    return `Triage complete. Risk level assessed as ${nextState.plan.riskLevel}.`;
  }
  if (nextState.status === 'error') {
    return `Triage failed: ${nextState.message}`;
  }
  return 'Ready.';
}

async function performTriageCall(params: {
  readonly values: TriageFormValues;
  readonly clarifications?: string;
  readonly signal: AbortSignal;
}): Promise<{ readonly nextState: WorkspaceState; readonly statusText: string }> {
  try {
    const nextState = await executeTriageRequest(params);
    return { nextState, statusText: statusMessageForResult(nextState) };
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      return { nextState: { status: 'idle' }, statusText: 'Triage request cancelled.' };
    }
    return {
      nextState: {
        status: 'error',
        message: 'Network connection interrupted while contacting CareBeacon.',
        guidance: 'Check your connection and retry. For immediate emergencies, call 911.',
        retryable: true,
      },
      statusText: 'Network error during triage request.',
    };
  }
}

function buildScenarioForm(scenario: DemoScenario): TriageFormValues {
  return {
    rawText: scenario.rawText,
    voiceTranscript: scenario.voiceTranscript,
    locationHint: scenario.locationHint,
    attachments: [],
    isSyntheticDemo: true,
  };
}

async function executeControllerAnalysis(params: {
  readonly formValues: TriageFormValues;
  readonly clarifications: string | undefined;
  readonly abortRef: React.RefObject<AbortController | null>;
  readonly setClientError: (val: string | null) => void;
  readonly setState: (val: WorkspaceState) => void;
  readonly setLiveStatus: (val: string) => void;
}) {
  params.abortRef.current?.abort();
  const controller = new AbortController();
  params.abortRef.current = controller;
  params.setClientError(null);
  params.setState({ status: 'loading' });
  params.setLiveStatus('Analyzing input with Gemini and verifying safety rules.');
  const outcome = await performTriageCall({
    values: params.formValues,
    signal: controller.signal,
    ...(params.clarifications ? { clarifications: params.clarifications } : {}),
  });
  if (params.abortRef.current !== controller) {
    return;
  }
  params.setState(outcome.nextState);
  params.setLiveStatus(outcome.statusText);
}

function useLifecycleRefs(formValues: TriageFormValues) {
  const abortRef = useRef<AbortController | null>(null);
  const formValuesRef = useRef<TriageFormValues>(formValues);
  const lastClarificationsRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    formValuesRef.current = formValues;
  }, [formValues]);

  useEffect(
    () => () => {
      abortRef.current?.abort();
      revokeDraftPreviews(formValuesRef.current);
    },
    [],
  );

  return { abortRef, lastClarificationsRef };
}

function useTriageController() {
  const [formValues, setFormValues] = useState<TriageFormValues>(EMPTY_FORM);
  const [clientError, setClientError] = useState<string | null>(null);
  const [state, setState] = useState<WorkspaceState>({ status: 'idle' });
  const [liveStatus, setLiveStatus] = useState('Ready for unstructured input.');
  const { abortRef, lastClarificationsRef } = useLifecycleRefs(formValues);

  const applyNext = (next: TriageFormValues, status: string, nextState?: WorkspaceState) => {
    abortRef.current?.abort();
    abortRef.current = null;
    lastClarificationsRef.current = undefined;
    revokeDraftPreviews(formValues);
    setFormValues(next);
    setClientError(null);
    if (nextState) setState(nextState);
    setLiveStatus(status);
  };

  const runAnalysis = (clarifications?: string) => {
    lastClarificationsRef.current = clarifications;
    return executeControllerAnalysis({
      formValues,
      clarifications,
      abortRef,
      setClientError,
      setState,
      setLiveStatus,
    });
  };

  return {
    formValues,
    setFormValues,
    clientError,
    setClientError,
    state,
    liveStatus,
    runAnalysis,
    retry: () => runAnalysis(lastClarificationsRef.current),
    cancel: () => abortRef.current?.abort(),
    reset: () => {
      applyNext(EMPTY_FORM, 'Cleared triage form.', { status: 'idle' });
    },
    applyScenario: (s: DemoScenario) => {
      applyNext(buildScenarioForm(s), `Loaded synthetic scenario: ${s.label}.`, { status: 'idle' });
    },
  };
}

/** TriageWorkspace exported symbol. */
export function TriageWorkspace() {
  const ctrl = useTriageController();

  return (
    <div className="space-y-6">
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {ctrl.liveStatus}
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        <div className="lg:col-span-5">
          <TriageInputForm
            values={ctrl.formValues}
            isLoading={ctrl.state.status === 'loading'}
            clientError={ctrl.clientError}
            onChange={ctrl.setFormValues}
            onClientError={ctrl.setClientError}
            onApplyScenario={ctrl.applyScenario}
            onSubmit={() => {
              void ctrl.runAnalysis();
            }}
            onCancel={ctrl.cancel}
            onReset={ctrl.reset}
          />
        </div>
        <div className="lg:col-span-7">
          <TriageOutputPane
            state={ctrl.state}
            onRetry={() => {
              void ctrl.retry();
            }}
            onClarify={(clarifications) => {
              void ctrl.runAnalysis(clarifications);
            }}
          />
        </div>
      </div>
    </div>
  );
}
