import {
  MAX_ATTACHMENT_BYTES,
  SUPPORTED_MIME_TYPES,
  type SupportedMimeType,
} from '@/shared/validation/file-signature';
import type { TriageAttachment } from '@/shared/validation/triage-input-schema';

/** ClientAttachmentDraft exported symbol. */
export interface ClientAttachmentDraft extends TriageAttachment {
  readonly sizeBytes: number;
  readonly previewUrl?: string;
}

function isSupportedMimeType(mime: string): mime is SupportedMimeType {
  return SUPPORTED_MIME_TYPES.some((allowed) => allowed === mime);
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIndex = result.indexOf(',');
      resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
    };
    reader.onerror = () => {
      reject(new Error(`Unable to read file ${file.name}.`));
    };
    reader.readAsDataURL(file);
  });
}

/** convertFileToDraft exported symbol. */
export async function convertFileToDraft(file: File): Promise<ClientAttachmentDraft> {
  if (!isSupportedMimeType(file.type)) {
    throw new Error(
      `Unsupported file format "${file.type || file.name}". Use PNG, JPEG, WEBP, PDF, WAV, MP3, OGG, or WEBM.`,
    );
  }
  if (file.size === 0 || file.size > MAX_ATTACHMENT_BYTES) {
    throw new Error(`File "${file.name}" must be between 1 byte and 4 MB.`);
  }

  const base64Data = await readFileAsBase64(file);
  const previewUrl = file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined;
  return {
    id: `${file.name}-${String(Date.now())}`,
    fileName: file.name,
    mimeType: file.type,
    base64Data,
    sizeBytes: file.size,
    ...(previewUrl ? { previewUrl } : {}),
  };
}
