'use client';

import type { ClientAttachmentDraft } from './attachment-utils';
import { AttachmentDropzone } from './AttachmentDropzone';
import type { DemoScenario } from './demo-scenarios';
import {
  LocalEmergencyNotice,
  LocationHintField,
  NarrativeTextField,
  ScenarioSelector,
  TriageFormActions,
} from './TriageFormSections';
import { VoiceInputControl } from './VoiceInputControl';

/** TriageFormValues exported symbol. */
export interface TriageFormValues {
  readonly rawText: string;
  readonly voiceTranscript: string;
  readonly locationHint: string;
  readonly attachments: readonly ClientAttachmentDraft[];
  readonly isSyntheticDemo: boolean;
}

/** TriageInputFormProps exported symbol. */
export interface TriageInputFormProps {
  readonly values: TriageFormValues;
  readonly isLoading: boolean;
  readonly clientError: string | null;
  readonly onChange: (next: TriageFormValues) => void;
  readonly onClientError: (message: string | null) => void;
  readonly onApplyScenario: (scenario: DemoScenario) => void;
  readonly onSubmit: () => void;
  readonly onCancel: () => void;
  readonly onReset: () => void;
}

function IntakeHeader() {
  return (
    <div className="space-y-1 border-b border-slate-700 pb-4">
      <h2 id="intake-heading" className="text-lg font-bold text-slate-100">
        1. Unstructured Input Capture
      </h2>
      <p className="text-sm text-slate-300">
        Paste messy care notes, utility/eviction letters, weather/hazard updates, dictate voice
        context, or attach photos/PDFs.
      </p>
    </div>
  );
}

function removeAttachmentById(values: TriageFormValues, id: string): TriageFormValues {
  const target = values.attachments.find((item) => item.id === id);
  if (target?.previewUrl) {
    URL.revokeObjectURL(target.previewUrl);
  }
  return { ...values, attachments: values.attachments.filter((item) => item.id !== id) };
}

function hasAnyInputValue(values: TriageFormValues): boolean {
  return Boolean(
    values.rawText.trim() || values.voiceTranscript.trim() || values.attachments.length,
  );
}

function TriageFormFields(props: {
  readonly values: TriageFormValues;
  readonly onChange: (next: TriageFormValues) => void;
  readonly onClientError: (message: string | null) => void;
}) {
  const updateText = (key: 'rawText' | 'voiceTranscript', val: string) => {
    props.onClientError(null);
    props.onChange({ ...props.values, [key]: val, isSyntheticDemo: false });
  };
  return (
    <>
      <NarrativeTextField
        rawText={props.values.rawText}
        onChangeText={(v) => {
          updateText('rawText', v);
        }}
      />
      <VoiceInputControl
        transcript={props.values.voiceTranscript}
        onTranscriptChange={(v) => {
          updateText('voiceTranscript', v);
        }}
      />
      <LocationHintField
        locationHint={props.values.locationHint}
        onChangeLocation={(locationHint) => {
          props.onChange({ ...props.values, locationHint });
        }}
      />
      <AttachmentDropzone
        attachments={props.values.attachments}
        onAddAttachment={(draft) => {
          props.onClientError(null);
          props.onChange({ ...props.values, attachments: [...props.values.attachments, draft] });
        }}
        onRemoveAttachment={(id) => {
          props.onChange(removeAttachmentById(props.values, id));
        }}
        onError={props.onClientError}
      />
    </>
  );
}

function TriageFormBody(props: TriageInputFormProps) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        props.onSubmit();
      }}
      className="space-y-4"
    >
      <TriageFormFields
        values={props.values}
        onChange={props.onChange}
        onClientError={props.onClientError}
      />
      {props.clientError && (
        <p
          role="alert"
          className="rounded-md border border-rose-700 bg-rose-950/60 px-3 py-2 text-sm text-rose-200"
        >
          {props.clientError}
        </p>
      )}
      <TriageFormActions
        isLoading={props.isLoading}
        hasAnyContent={hasAnyInputValue(props.values)}
        hasLocation={props.values.locationHint.length > 0}
        onCancel={props.onCancel}
        onReset={props.onReset}
      />
    </form>
  );
}

/** TriageInputForm exported symbol. */
export function TriageInputForm(props: TriageInputFormProps) {
  return (
    <section
      aria-labelledby="intake-heading"
      className="rounded-xl border border-slate-700 bg-slate-900 p-5 shadow-xs"
    >
      <IntakeHeader />
      <div className="mt-4 space-y-5">
        <ScenarioSelector onSelect={props.onApplyScenario} />
        <LocalEmergencyNotice
          narrative={`${props.values.rawText} ${props.values.voiceTranscript}`}
        />
        <TriageFormBody {...props} />
      </div>
    </section>
  );
}
