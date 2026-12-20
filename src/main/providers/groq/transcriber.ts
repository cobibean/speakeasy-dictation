import { SpeakeasyError } from '../../errors.js';
import { audioFilenameForMimeType } from '../../audio-format.js';
import type { Transcriber, TranscriptionInput } from '../types.js';

const GROQ_STT_ENDPOINT = 'https://api.groq.com/openai/v1/audio/transcriptions';
const NO_SPEECH_PROBABILITY_THRESHOLD = 0.8;
const STT_TIMEOUT_MS = 60_000;

interface GroqTranscription {
  text?: unknown;
  duration?: unknown;
  segments?: Array<{ end?: unknown; no_speech_prob?: unknown } | null>;
}

const readTranscript = async (response: Response): Promise<string> => {
  // A JSON parser error can include the response text. Keep it out of diagnostics.
  const payload: GroqTranscription | null = await response.json().catch(() => null);
  if (typeof payload?.text !== 'string') {
    throw new Error('Invalid Groq transcription response.');
  }

  const text = payload.text.trim();
  const { duration, segments } = payload;
  if (!text || !Array.isArray(segments) || segments.length === 0) return text;

  // Match hosted silence detection. A short reply like “Thank you” is valid
  // speech unless the entire clip shows silence or implausible timestamps.
  const silent = segments.every(segment => {
    const probability = segment?.no_speech_prob;
    return typeof probability === 'number' && probability >= NO_SPEECH_PROBABILITY_THRESHOLD && probability <= 1;
  });
  if (silent) return '';

  if (typeof duration === 'number' && duration > 0) {
    const latestEnd = duration + Math.max(2, duration * 0.25);
    if (segments.every(segment =>
      typeof segment?.end === 'number' && Number.isFinite(segment.end) && segment.end > latestEnd
    )) return '';
  }
  return text;
};

export class GroqTranscriber implements Transcriber {
  constructor(private readonly apiKey: string) {}

  async transcribe({ audioBuffer, mimeType }: TranscriptionInput): Promise<string> {
    const formData = new FormData();
    formData.append(
      'file',
      new Blob([audioBuffer], { type: mimeType }),
      audioFilenameForMimeType(mimeType)
    );
    formData.append('model', 'whisper-large-v3-turbo');
    formData.append('response_format', 'verbose_json');

    const response = await fetch(GROQ_STT_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`
      },
      body: formData,
      // Keep the deadline alive through response.json(), even if headers arrive
      // immediately. A stalled provider must not hold the next dictation forever.
      signal: AbortSignal.timeout(STT_TIMEOUT_MS)
    });

    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      if (response.status === 401) {
        // Route rejected keys to the existing account recovery action. Leave
        // the stored key alone so the owner can inspect or replace it.
        throw new SpeakeasyError('missing-api-key', 'Groq STT failed: 401. Check your API key.');
      }
      throw new Error(`Groq STT failed: ${response.status}`);
    }

    return readTranscript(response);
  }
}
