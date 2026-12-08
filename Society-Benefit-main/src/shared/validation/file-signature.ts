/** SUPPORTED_MIME_TYPES exported symbol. */
export const SUPPORTED_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
  'audio/wav',
  'audio/mpeg',
  'audio/ogg',
  'audio/webm',
] as const;

/** SupportedMimeType exported symbol. */
export type SupportedMimeType = (typeof SUPPORTED_MIME_TYPES)[number];

/** MAX_ATTACHMENT_BYTES exported symbol. */
export const MAX_ATTACHMENT_BYTES = 4 * 1024 * 1024;
/** MAX_ATTACHMENTS_COUNT exported symbol. */
export const MAX_ATTACHMENTS_COUNT = 3;

function hasBytesAt(bytes: Uint8Array, offset: number, signature: readonly number[]): boolean {
  if (bytes.length < offset + signature.length) {
    return false;
  }
  return signature.every((expected, index) => bytes[offset + index] === expected);
}

function isPng(bytes: Uint8Array): boolean {
  return hasBytesAt(bytes, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
}

function isJpeg(bytes: Uint8Array): boolean {
  return hasBytesAt(bytes, 0, [0xff, 0xd8, 0xff]);
}

function isWebp(bytes: Uint8Array): boolean {
  return (
    hasBytesAt(bytes, 0, [0x52, 0x49, 0x46, 0x46]) && hasBytesAt(bytes, 8, [0x57, 0x45, 0x42, 0x50])
  );
}

function isPdf(bytes: Uint8Array): boolean {
  return hasBytesAt(bytes, 0, [0x25, 0x50, 0x44, 0x46, 0x2d]);
}

function isWav(bytes: Uint8Array): boolean {
  return (
    hasBytesAt(bytes, 0, [0x52, 0x49, 0x46, 0x46]) && hasBytesAt(bytes, 8, [0x57, 0x41, 0x56, 0x45])
  );
}

function isMp3(bytes: Uint8Array): boolean {
  const hasId3 = hasBytesAt(bytes, 0, [0x49, 0x44, 0x33]);
  const hasFrameSync = bytes.length >= 2 && bytes[0] === 0xff && ((bytes[1] ?? 0) & 0xe0) === 0xe0;
  return hasId3 || hasFrameSync;
}

function isOgg(bytes: Uint8Array): boolean {
  return hasBytesAt(bytes, 0, [0x4f, 0x67, 0x67, 0x53]);
}

function isWebm(bytes: Uint8Array): boolean {
  return hasBytesAt(bytes, 0, [0x1a, 0x45, 0xdf, 0xa3]);
}

const SIGNATURE_MATCHERS: Readonly<Record<SupportedMimeType, (bytes: Uint8Array) => boolean>> = {
  'image/png': isPng,
  'image/jpeg': isJpeg,
  'image/webp': isWebp,
  'application/pdf': isPdf,
  'audio/wav': isWav,
  'audio/mpeg': isMp3,
  'audio/ogg': isOgg,
  'audio/webm': isWebm,
};

const BASE64_BODY_REGEX = /^[A-Za-z0-9+/]+={0,2}$/;

/** decodeAndVerifyAttachmentSignature exported symbol. */
export function decodeAndVerifyAttachmentSignature(
  base64Data: string,
  declaredMimeType: SupportedMimeType,
):
  | { readonly valid: true; readonly bytes: Uint8Array }
  | { readonly valid: false; readonly reason: string } {
  const sanitized = base64Data.trim();
  if (sanitized.length === 0 || sanitized.length % 4 !== 0 || !BASE64_BODY_REGEX.test(sanitized)) {
    return { valid: false, reason: 'Attachment data must be valid base64.' };
  }

  const buffer = Buffer.from(sanitized, 'base64');
  const bytes = new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  if (bytes.byteLength === 0) {
    return { valid: false, reason: 'Attachment file is empty.' };
  }
  if (bytes.byteLength > MAX_ATTACHMENT_BYTES) {
    return {
      valid: false,
      reason: `Attachment exceeds maximum size of ${String(MAX_ATTACHMENT_BYTES / (1024 * 1024))} MB.`,
    };
  }

  const matcher = SIGNATURE_MATCHERS[declaredMimeType];
  if (!matcher(bytes)) {
    return {
      valid: false,
      reason: `File signature does not match declared media type (${declaredMimeType}).`,
    };
  }

  return { valid: true, bytes };
}
