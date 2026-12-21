import { isCaptureId } from './latency.js';
import type { AudioCapturePayload } from './types.js';

export const MAX_CAPTURE_DURATION_MS = 5 * 60 * 1000;
export const MAX_CAPTURE_AUDIO_BYTES = 64 * 1024 * 1024;
export const STREAMING_PCM_MIME_TYPE = 'audio/pcm;rate=16000';

const ALLOWED_CAPTURE_MIME_TYPES = new Set([
  'audio/webm',
  'audio/webm;codecs=opus',
  'audio/ogg',
  'audio/ogg;codecs=opus',
  'audio/mp4',
  'audio/wav',
  'audio/x-wav'
]);

export type CapturePayloadValidation =
  | { valid: true }
  | { valid: false; reason: string };

export const validateAudioCapturePayload = (
  payload: unknown,
  hasActiveStream?: (captureId: string) => boolean
): CapturePayloadValidation => {
  if (typeof payload !== 'object' || payload === null) {
    return { valid: false, reason: 'Capture payload is missing.' };
  }

  const candidate = payload as Partial<AudioCapturePayload>;
  if (candidate.streaming !== undefined && typeof candidate.streaming !== 'boolean') {
    return { valid: false, reason: 'Invalid capture mode.' };
  }
  if (candidate.streaming && (!isCaptureId(candidate.captureId) || !hasActiveStream?.(candidate.captureId))) {
    return { valid: false, reason: 'The live capture is unavailable.' };
  }
  if (!(candidate.audioBuffer instanceof ArrayBuffer)) {
    return { valid: false, reason: 'Invalid capture audio.' };
  }
  // A stream already sent PCM over STREAM_APPEND. Its final IPC carries no
  // second audio recording. Batch and Practice must still carry real bytes.
  if (candidate.streaming && candidate.audioBuffer.byteLength !== 0) {
    return { valid: false, reason: 'Unexpected audio at the end of a live capture.' };
  }
  if (!candidate.streaming && candidate.audioBuffer.byteLength === 0) {
    return { valid: false, reason: 'Capture audio is empty.' };
  }
  if (candidate.audioBuffer.byteLength > MAX_CAPTURE_AUDIO_BYTES) {
    return { valid: false, reason: 'Capture audio exceeds the supported size.' };
  }
  if (
    typeof candidate.durationMs !== 'number' ||
    !Number.isFinite(candidate.durationMs) ||
    candidate.durationMs <= 0 ||
    candidate.durationMs > MAX_CAPTURE_DURATION_MS + 1000
  ) {
    return { valid: false, reason: 'Capture duration is invalid or exceeds five minutes.' };
  }
  if (
    typeof candidate.mimeType !== 'string' ||
    (candidate.streaming
      ? candidate.mimeType !== STREAMING_PCM_MIME_TYPE
      : !ALLOWED_CAPTURE_MIME_TYPES.has(candidate.mimeType.toLowerCase()))
  ) {
    return { valid: false, reason: 'Capture audio format is unsupported.' };
  }

  return { valid: true };
};
