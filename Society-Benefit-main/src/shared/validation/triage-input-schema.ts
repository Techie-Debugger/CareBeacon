import { z } from 'zod';
import { MAX_ATTACHMENTS_COUNT, SUPPORTED_MIME_TYPES } from './file-signature';

/** MAX_INPUT_TEXT_LENGTH exported symbol. */
export const MAX_INPUT_TEXT_LENGTH = 12000;
const MAX_LOCATION_LENGTH = 120;

/** InputSourceModalitySchema exported symbol. */
export const InputSourceModalitySchema = z.enum([
  'text',
  'voice_transcript',
  'image',
  'pdf_document',
  'audio_recording',
]);

const TriageAttachmentSchema = z.object({
  id: z.string().trim().min(1).max(64),
  fileName: z.string().trim().min(1).max(160),
  mimeType: z.enum(SUPPORTED_MIME_TYPES),
  base64Data: z.string().min(4).max(6_000_000),
});

/** TriageRequestSchema exported symbol. */
export const TriageRequestSchema = z
  .object({
    rawText: z.string().max(MAX_INPUT_TEXT_LENGTH).default(''),
    voiceTranscript: z.string().max(MAX_INPUT_TEXT_LENGTH).default(''),
    locationHint: z.string().trim().max(MAX_LOCATION_LENGTH).optional(),
    attachments: z.array(TriageAttachmentSchema).max(MAX_ATTACHMENTS_COUNT).default([]),
    clarifications: z.string().max(2000).optional(),
    isSyntheticDemo: z.boolean().default(false),
  })
  .refine(
    (data) =>
      data.rawText.trim().length > 0 ||
      data.voiceTranscript.trim().length > 0 ||
      data.attachments.length > 0,
    {
      error: 'Provide at least text notes, a voice transcript, or a supported attachment.',
    },
  );

/** InputSourceModality exported symbol. */
export type InputSourceModality = z.infer<typeof InputSourceModalitySchema>;
/** TriageAttachment exported symbol. */
export type TriageAttachment = z.infer<typeof TriageAttachmentSchema>;
/** TriageRequest exported symbol. */
export type TriageRequest = z.infer<typeof TriageRequestSchema>;
