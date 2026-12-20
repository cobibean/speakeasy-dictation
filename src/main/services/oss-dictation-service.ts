import { shouldSkipLlmPolish, withPolishTimeout } from '../../shared/polish-policy.js';
import { SpeakeasyError, toErrorCode } from '../errors.js';
import type { logLatencyMark } from '../latency-log.js';
import { getPolishProfile } from '../polish-prompts.js';
import { GroqPolisher, type CleanupResult } from '../providers/groq/polisher.js';
import { GroqTranscriber } from '../providers/groq/transcriber.js';
import type { DictationService, ServiceCaptureInput, ServiceCaptureResult } from '../providers/types.js';

export class OssDictationService implements DictationService {
  constructor(
    private readonly apiKey: string,
    private readonly polishModel: string,
    private readonly mark: typeof logLatencyMark
  ) {}

  async processCapture(input: ServiceCaptureInput): Promise<ServiceCaptureResult> {
    const sttStartedAtMs = performance.now();
    let rawTranscript: string | undefined;
    try {
      rawTranscript = await new GroqTranscriber(this.apiKey).transcribe({
        audioBuffer: input.audioBuffer,
        mimeType: input.mimeType
      });
    } catch (error) {
      if (error instanceof SpeakeasyError) throw error;
      throw new SpeakeasyError(
        toErrorCode(error, 'transcription-failed'),
        'Transcription failed.',
        error
      );
    } finally {
      this.mark(input.captureId, 'main.stt_total', performance.now() - sttStartedAtMs, {
        audioBytes: input.audioBuffer.byteLength,
        mimeType: input.mimeType,
        ...(rawTranscript !== undefined ? { transcriptChars: rawTranscript.length } : {})
      });
    }

    // Only the transcriber has evidence of silence. A short reply is valid speech.
    if (!rawTranscript) return { text: '' };
    if (!input.polishBeforePaste) return { text: rawTranscript, cleanupOutcome: 'disabled' };
    if (shouldSkipLlmPolish(rawTranscript, input.cleanupStrength)) {
      return { text: rawTranscript, cleanupOutcome: 'skipped' };
    }

    const polishStartedAtMs = performance.now();
    let text = rawTranscript;
    try {
      input.onPolishing?.();
      const profile = getPolishProfile(input.cleanupStrength);
      const polisher = new GroqPolisher(this.apiKey, profile.prompt, profile.temperature, this.polishModel);
      const result = await withPolishTimeout<CleanupResult>(
        (signal) => polisher.polishWithOutcome(rawTranscript, signal),
        { text: rawTranscript, outcome: 'timeout' }
      );
      text = result.text;
      return { text, cleanupOutcome: result.outcome };
    } catch {
      return { text: rawTranscript, cleanupOutcome: 'provider-error' };
    } finally {
      this.mark(input.captureId, 'main.polish_total', performance.now() - polishStartedAtMs, {
        polish: true,
        cleanupStrength: input.cleanupStrength,
        transcriptChars: text.length
      });
    }
  }
}
