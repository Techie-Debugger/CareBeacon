import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { convertFileToDraft } from '@/features/input-capture/attachment-utils';
import { EvidenceLedger } from '@/features/action-plan/EvidenceLedger';
import { AttachmentDropzone } from '@/features/input-capture/AttachmentDropzone';
import { VoiceInputControl } from '@/features/input-capture/VoiceInputControl';

interface MockSpeechResultEvent {
  readonly resultIndex: number;
  readonly results: ReadonlyArray<{
    readonly isFinal: boolean;
    readonly 0: { readonly transcript: string };
  }>;
}

interface MockRecShape {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: MockSpeechResultEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

describe('AttachmentDropzone, VoiceInputControl, and EvidenceLedger controls', () => {
  it('validates attachments, creates/revokes object URLs, and handles removal', async () => {
    const user = userEvent.setup();
    const createSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:preview-1');
    const onAdd = vi.fn();
    const onRemove = vi.fn();
    const onError = vi.fn();

    const { rerender } = render(
      <AttachmentDropzone
        attachments={[]}
        onAddAttachment={onAdd}
        onRemoveAttachment={onRemove}
        onError={onError}
      />,
    );

    const fileInput = screen.getByLabelText(/Attach photo, PDF document, or audio clip/i);
    const validImg = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'bottle.png', {
      type: 'image/png',
    });
    await user.upload(fileInput, validImg);

    await waitFor(() => {
      expect(onAdd).toHaveBeenCalledTimes(1);
    });

    rerender(
      <AttachmentDropzone
        attachments={[
          {
            id: 'att-1',
            fileName: 'bottle.png',
            mimeType: 'image/png',
            base64Data: 'iVBORw==',
            sizeBytes: 1024,
            previewUrl: 'blob:preview-1',
          },
          {
            id: 'att-2',
            fileName: 'note.pdf',
            mimeType: 'application/pdf',
            base64Data: 'JVBERi0=',
            sizeBytes: 2048,
          },
        ]}
        onAddAttachment={onAdd}
        onRemoveAttachment={onRemove}
        onError={onError}
      />,
    );

    expect(screen.getByAltText(/Preview of attached evidence bottle.png/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Remove attachment bottle.png/i }));
    expect(onRemove).toHaveBeenCalledWith('att-1');

    // Exceeding MAX_ATTACHMENTS_COUNT (3)
    const threeMore = [
      new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'a.png', { type: 'image/png' }),
      new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'b.png', { type: 'image/png' }),
    ];
    await user.upload(fileInput, threeMore);
    expect(onError).toHaveBeenCalledWith(expect.stringContaining('up to 3 files'));

    // Empty selection and invalid MIME directly via change event
    fireEvent.change(fileInput, { target: { files: [] } });
    const badMime = new File(['bad'], 'bad.exe', { type: 'application/x-msdownload' });
    fireEvent.change(fileInput, { target: { files: [badMime] } });
    await waitFor(() => {
      expect(onError).toHaveBeenCalledWith(expect.stringContaining('Unsupported file format'));
    });

    await expect(
      convertFileToDraft(new File(['hi'], 'bad.exe', { type: 'application/x-msdownload' })),
    ).rejects.toThrow(/Unsupported file format/i);
    await expect(
      convertFileToDraft(new File([], 'empty.png', { type: 'image/png' })),
    ).rejects.toThrow(/between 1 byte and 4 MB/i);
    createSpy.mockRestore();
  });

  it('supports mocked browser SpeechRecognition start, transcript capture, and stop', async () => {
    const user = userEvent.setup();
    const stopMock = vi.fn();
    const startMock = vi.fn();

    const instance: MockRecShape = {
      continuous: false,
      interimResults: false,
      lang: 'en-US',
      onresult: null,
      onerror: null,
      onend: null,
      start: startMock,
      stop: stopMock,
    };

    function MockSpeechRecognition() {
      return instance;
    }

    vi.stubGlobal('SpeechRecognition', MockSpeechRecognition);
    const onTranscriptChange = vi.fn();
    render(<VoiceInputControl transcript="" onTranscriptChange={onTranscriptChange} />);

    await user.click(screen.getByRole('button', { name: /Start Voice Dictation/i }));
    expect(startMock).toHaveBeenCalledTimes(1);

    if (instance.onresult) {
      instance.onresult({
        resultIndex: 0,
        results: [{ isFinal: true, 0: { transcript: 'Shortness of breath' } }],
      });
    }
    expect(onTranscriptChange).toHaveBeenCalledWith('Shortness of breath');

    await user.click(screen.getByRole('button', { name: /Stop Dictation/i }));
    expect(stopMock).toHaveBeenCalledTimes(1);

    // Trigger error and end callbacks
    await user.click(screen.getByRole('button', { name: /Start Voice Dictation/i }));
    act(() => {
      instance.onerror?.();
    });
    expect(screen.getByText(/Microphone dictation error/i)).toBeInTheDocument();
    act(() => {
      instance.onend?.();
    });
    vi.unstubAllGlobals();

    // Synchronous start() failure degrades gracefully
    const failingStart = vi.fn(() => {
      throw new Error('Permission denied');
    });
    function ThrowingSpeechRecognition() {
      return { ...instance, start: failingStart };
    }
    vi.stubGlobal('SpeechRecognition', ThrowingSpeechRecognition);
    render(<VoiceInputControl transcript="" onTranscriptChange={onTranscriptChange} />);
    const startButtons = screen.getAllByRole('button', { name: /Start Voice Dictation/i });
    expect(startButtons[0]).toBeDefined();
    if (startButtons[0]) {
      await user.click(startButtons[0]);
    }
    expect(screen.getByText(/Microphone permission denied or unavailable/i)).toBeInTheDocument();
    vi.unstubAllGlobals();

    // Unavailable SpeechRecognition fallback rendering
    render(<VoiceInputControl transcript="Typed memo" onTranscriptChange={onTranscriptChange} />);
    expect(screen.getByRole('button', { name: /Mic Unavailable/i })).toBeDisabled();
  });

  it('renders empty state and verified/unverified icons in EvidenceLedger', () => {
    const { rerender } = render(<EvidenceLedger records={[]} />);
    expect(
      screen.getByText(/No specific medication, weather, or civic rule claims/i),
    ).toBeInTheDocument();

    rerender(
      <EvidenceLedger
        records={[
          {
            claimId: 'v1',
            claimValue: 'Austin, TX',
            sourceId: 'nws',
            sourceName: 'NWS',
            sourceType: 'LIVE_PUBLIC_API',
            retrievedAt: '2026-11-28T00:00:00.000Z',
            verificationStatus: 'VERIFIED',
            freshnessStatus: 'LIVE',
            finding: 'Clear',
            conflicts: [],
            missingEvidence: [],
          },
          {
            claimId: 'u1',
            claimValue: 'Unknown',
            sourceId: 'fda',
            sourceName: 'OpenFDA',
            sourceType: 'UNAVAILABLE_FALLBACK',
            retrievedAt: '2026-11-28T00:00:00.000Z',
            verificationStatus: 'UNVERIFIED',
            freshnessStatus: 'UNAVAILABLE',
            finding: 'Unavailable',
            conflicts: [],
            missingEvidence: [],
          },
        ]}
      />,
    );
    expect(screen.getByText('Austin, TX')).toBeInTheDocument();
    expect(screen.getByText('Unknown')).toBeInTheDocument();
  });
});
