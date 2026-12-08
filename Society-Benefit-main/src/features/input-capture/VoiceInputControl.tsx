'use client';

import { Mic, MicOff } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { MAX_INPUT_TEXT_LENGTH } from '@/shared/validation/triage-input-schema';

interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly 0: { readonly transcript: string } | undefined;
}

interface SpeechRecognitionEventLike {
  readonly resultIndex: number;
  readonly results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function isSpeechConstructor(value: unknown): value is SpeechRecognitionConstructor {
  return typeof value === 'function';
}

function getSpeechConstructor(): SpeechRecognitionConstructor | undefined {
  if (typeof window === 'undefined') {
    return undefined;
  }
  const standard: unknown = Reflect.get(window, 'SpeechRecognition');
  if (isSpeechConstructor(standard)) {
    return standard;
  }
  const webkit: unknown = Reflect.get(window, 'webkitSpeechRecognition');
  return isSpeechConstructor(webkit) ? webkit : undefined;
}

const emptySubscribe = () => () => undefined;

function extractFinalTranscript(event: SpeechRecognitionEventLike): string {
  let addition = '';
  for (let i = event.resultIndex; i < event.results.length; i += 1) {
    const result = event.results[i];
    if (result?.isFinal && result[0]?.transcript) {
      addition += `${result[0].transcript} `;
    }
  }
  return addition.trim();
}

function startRecognition(params: {
  readonly SpeechCtor: new () => SpeechRecognitionLike;
  readonly onFinalText: (addition: string) => void;
  readonly onError: () => void;
  readonly onEnd: () => void;
}): SpeechRecognitionLike {
  const instance = new params.SpeechCtor();
  instance.continuous = true;
  instance.interimResults = false;
  instance.lang = 'en-US';
  instance.onresult = (event) => {
    const addition = extractFinalTranscript(event);
    if (addition.length > 0) {
      params.onFinalText(addition);
    }
  };
  instance.onerror = params.onError;
  instance.onend = params.onEnd;
  instance.start();
  return instance;
}

function VoiceHeaderBar(props: {
  readonly isListening: boolean;
  readonly speechSupported: boolean;
  readonly onToggle: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <label htmlFor="voice-transcript-input" className="text-sm font-semibold text-slate-100">
        Voice Dictation / Spoken Transcript (Optional)
      </label>
      <button
        type="button"
        onClick={props.onToggle}
        disabled={!props.speechSupported}
        aria-pressed={props.isListening}
        className="inline-flex min-h-10 items-center gap-2 rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm font-medium text-slate-100 hover:bg-slate-950 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {props.isListening ? (
          <MicOff className="h-4 w-4 text-rose-300" aria-hidden="true" />
        ) : (
          <Mic className="h-4 w-4 text-sky-400" aria-hidden="true" />
        )}
        {props.isListening
          ? 'Stop Dictation'
          : props.speechSupported
            ? 'Start Voice Dictation'
            : 'Mic Unavailable (Use Text)'}
      </button>
    </div>
  );
}

function beginSpeechSession(params: {
  readonly SpeechCtor: new () => SpeechRecognitionLike;
  readonly transcriptRef: React.RefObject<string>;
  readonly onTranscriptChange: (next: string) => void;
  readonly setIsListening: (val: boolean) => void;
  readonly setStatusMessage: (msg: string) => void;
}): SpeechRecognitionLike | null {
  try {
    const instance = startRecognition({
      SpeechCtor: params.SpeechCtor,
      onFinalText: (addition) => {
        params.onTranscriptChange(`${params.transcriptRef.current} ${addition}`.trim());
      },
      onError: () => {
        params.setIsListening(false);
        params.setStatusMessage('Microphone dictation error. You can type directly below.');
      },
      onEnd: () => {
        params.setIsListening(false);
      },
    });
    params.setIsListening(true);
    params.setStatusMessage('Listening for voice input. Press Stop Dictation when finished.');
    return instance;
  } catch {
    params.setIsListening(false);
    params.setStatusMessage('Microphone permission denied or unavailable; type directly below.');
    return null;
  }
}

function useVoiceDictation(transcript: string, onTranscriptChange: (next: string) => void) {
  const [isListening, setIsListening] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const transcriptRef = useRef(transcript);
  const speechSupported = useSyncExternalStore(
    emptySubscribe,
    () => Boolean(getSpeechConstructor()),
    () => false,
  );

  useEffect(() => {
    transcriptRef.current = transcript;
  }, [transcript]);
  useEffect(() => () => recognitionRef.current?.stop(), []);

  function toggleListening() {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      setStatusMessage('Voice dictation stopped.');
      return;
    }
    const SpeechCtor = getSpeechConstructor();
    if (!SpeechCtor) {
      setStatusMessage('Browser voice dictation is unavailable; type in the transcript box.');
      return;
    }
    recognitionRef.current = beginSpeechSession({
      SpeechCtor,
      transcriptRef,
      onTranscriptChange,
      setIsListening,
      setStatusMessage,
    });
  }

  return { isListening, statusMessage, speechSupported, toggleListening };
}

/** VoiceInputControl exported symbol. */
export function VoiceInputControl(props: {
  readonly transcript: string;
  readonly onTranscriptChange: (next: string) => void;
}) {
  const voice = useVoiceDictation(props.transcript, props.onTranscriptChange);
  return (
    <div className="space-y-2">
      <VoiceHeaderBar
        isListening={voice.isListening}
        speechSupported={voice.speechSupported}
        onToggle={voice.toggleListening}
      />
      <textarea
        id="voice-transcript-input"
        rows={2}
        maxLength={MAX_INPUT_TEXT_LENGTH}
        value={props.transcript}
        onChange={(e) => {
          props.onTranscriptChange(e.target.value);
        }}
        placeholder="Speak using Start Voice Dictation or type/paste a voice memo transcript here..."
        className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500"
      />
      {voice.statusMessage && (
        <p className="text-xs text-slate-300" aria-live="polite">
          {voice.statusMessage}
        </p>
      )}
    </div>
  );
}
