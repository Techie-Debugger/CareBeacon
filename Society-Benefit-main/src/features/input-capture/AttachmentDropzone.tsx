'use client';

import { FileText, Paperclip, Trash2 } from 'lucide-react';
import Image from 'next/image';
import { useRef } from 'react';
import { MAX_ATTACHMENTS_COUNT } from '@/shared/validation/file-signature';
import { convertFileToDraft, type ClientAttachmentDraft } from './attachment-utils';

function AttachmentListItem(props: {
  readonly attachment: ClientAttachmentDraft;
  readonly onRemove: (id: string) => void;
}) {
  const { attachment } = props;
  return (
    <li className="flex items-center justify-between gap-3 rounded-md border border-slate-700 bg-slate-950 p-2">
      <div className="flex min-w-0 items-center gap-2.5">
        {attachment.previewUrl ? (
          <Image
            src={attachment.previewUrl}
            alt={`Preview of attached evidence ${attachment.fileName}`}
            width={40}
            height={40}
            unoptimized
            className="h-10 w-10 shrink-0 rounded object-cover"
          />
        ) : (
          <FileText className="h-5 w-5 shrink-0 text-slate-300" aria-hidden="true" />
        )}
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-slate-100">{attachment.fileName}</p>
          <p className="text-xs text-slate-300">
            {attachment.mimeType} · {Math.max(1, Math.round(attachment.sizeBytes / 1024))} KB
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={() => {
          props.onRemove(attachment.id);
        }}
        aria-label={`Remove attachment ${attachment.fileName}`}
        className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-md text-slate-300 hover:bg-slate-800 hover:text-rose-300"
      >
        <Trash2 className="h-4 w-4" aria-hidden="true" />
      </button>
    </li>
  );
}

async function processSelectedFiles(params: {
  readonly files: FileList | null;
  readonly existingCount: number;
  readonly onAdd: (draft: ClientAttachmentDraft) => void;
  readonly onError: (msg: string) => void;
}): Promise<void> {
  if (!params.files || params.files.length === 0) {
    return;
  }
  if (params.existingCount + params.files.length > MAX_ATTACHMENTS_COUNT) {
    params.onError(
      `You can attach up to ${String(MAX_ATTACHMENTS_COUNT)} files per triage request.`,
    );
    return;
  }
  for (const file of Array.from(params.files)) {
    try {
      params.onAdd(await convertFileToDraft(file));
    } catch (err) {
      params.onError(err instanceof Error ? err.message : 'Unable to attach file.');
    }
  }
}

function AttachmentPickerHeader(props: {
  readonly disabled: boolean;
  readonly onTrigger: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="text-sm font-semibold text-slate-100">
        Photos, Documents, or Audio Clips (Optional, max {MAX_ATTACHMENTS_COUNT})
      </span>
      <button
        type="button"
        onClick={props.onTrigger}
        disabled={props.disabled}
        className="inline-flex min-h-10 items-center gap-2 rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm font-medium text-slate-100 hover:bg-slate-950 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <Paperclip className="h-4 w-4 text-sky-400" aria-hidden="true" />
        Attach Evidence File
      </button>
    </div>
  );
}

function AttachmentList(props: {
  readonly attachments: readonly ClientAttachmentDraft[];
  readonly onRemove: (id: string) => void;
}) {
  if (props.attachments.length === 0) {
    return null;
  }
  return (
    <ul className="space-y-2" aria-label="Attached evidence files">
      {props.attachments.map((att) => (
        <AttachmentListItem key={att.id} attachment={att} onRemove={props.onRemove} />
      ))}
    </ul>
  );
}

/** AttachmentDropzone exported symbol. */
export function AttachmentDropzone(props: {
  readonly attachments: readonly ClientAttachmentDraft[];
  readonly onAddAttachment: (draft: ClientAttachmentDraft) => void;
  readonly onRemoveAttachment: (id: string) => void;
  readonly onError: (message: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  return (
    <div className="space-y-2">
      <AttachmentPickerHeader
        disabled={props.attachments.length >= MAX_ATTACHMENTS_COUNT}
        onTrigger={() => inputRef.current?.click()}
      />
      <input
        ref={inputRef}
        type="file"
        multiple
        aria-label="Attach photo, PDF document, or audio clip"
        accept=".png,.jpg,.jpeg,.webp,.pdf,.wav,.mp3,.ogg,.webm,image/png,image/jpeg,image/webp,application/pdf,audio/*"
        onChange={(e) => {
          void processSelectedFiles({
            files: e.target.files,
            existingCount: props.attachments.length,
            onAdd: props.onAddAttachment,
            onError: props.onError,
          }).then(() => {
            if (inputRef.current) {
              inputRef.current.value = '';
            }
          });
        }}
        className="sr-only"
      />
      <p className="text-xs text-slate-300">
        Supported: PNG, JPEG, WEBP, PDF, WAV, MP3, OGG, WEBM (up to 4 MB each). Files are checked by
        byte signature and are not persisted by default.
      </p>
      <AttachmentList attachments={props.attachments} onRemove={props.onRemoveAttachment} />
    </div>
  );
}
