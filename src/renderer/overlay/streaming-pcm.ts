export interface StreamingPcmCapture {
  readonly meterSource: MediaStreamAudioSourceNode;
  finish(): Promise<void>;
  cancel(): void;
}

const MAX_PENDING_BYTES = 256_000; // Eight seconds at 16 kHz mono PCM16.
const DRAIN_TIMEOUT_MS = 1_000;

export async function createStreamingPcm(stream: MediaStream, captureId: string, onLimit: () => void): Promise<StreamingPcmCapture | null> {
  const api = window.speakeasy;
  if (!api || !await api.beginStreamingCapture(captureId)) return null;

  let context: AudioContext | undefined;
  let node: AudioWorkletNode | undefined;
  let source: MediaStreamAudioSourceNode | undefined;
  let pendingBytes = 0;
  let closed = false, flushed = false, limitReached = false;
  let error: Error | undefined;
  let drained!: () => void;
  const drain = new Promise<void>(resolve => { drained = resolve; });

  const close = () => {
    if (closed) return;
    closed = true;
    if (node) node.port.onmessage = null;
    source?.disconnect();
    node?.disconnect();
    void context?.close();
  };
  const fail = (cause: unknown) => {
    if (error) return;
    error = cause instanceof Error ? cause : new Error('Live audio failed.');
    close();
    drained();
    api.cancelStreamingCapture(captureId);
  };

  // The main handler synchronously appends each invocation in send order.
  // Don't serialize those sends on round trips back to the renderer.
  const append = async (packet: ArrayBuffer) => {
    const bytes = packet.byteLength;
    if (pendingBytes + bytes > MAX_PENDING_BYTES) {
      fail(new Error('Live audio buffer overflow.'));
      return;
    }
    pendingBytes += bytes;
    try {
      const capped = await api.appendStreamingCapture(captureId, packet);
      if (capped && !closed && !limitReached) {
        limitReached = true;
        onLimit();
      }
    } catch (cause) {
      fail(cause);
    } finally {
      pendingBytes -= bytes;
      if (flushed && !pendingBytes) drained();
    }
  };

  try {
    context = new AudioContext({ sampleRate: 16000 });
    if (context.sampleRate !== 16000) throw new Error('Unsupported capture sample rate.');
    await context.audioWorklet.addModule(new URL('./pcm-worklet.js?no-inline', import.meta.url).href);
    node = new AudioWorkletNode(context, 'speakeasy-pcm');
    node.port.onmessage = event => {
      if (closed || flushed) return;
      if (event.data?.flushed) {
        flushed = true;
        if (!pendingBytes) drained();
      } else if (!limitReached && event.data instanceof ArrayBuffer) {
        void append(event.data);
      }
    };
    source = context.createMediaStreamSource(stream);
    source.connect(node);
    // Worklet must be pulled; its output is silence, never microphone monitoring.
    node.connect(context.destination);
    await context.resume();
    return {
      meterSource: source,
      async finish() {
        if (error) throw error;
        if (closed) return;
        // The last worklet packet and all outstanding IPC replies share the deadline.
        const timer = setTimeout(() => fail(new Error('Audio drain timed out.')), DRAIN_TIMEOUT_MS);
        try {
          node!.port.postMessage('flush');
          await drain;
          if (error) throw error;
        } catch (cause) {
          fail(cause);
          throw cause;
        } finally {
          clearTimeout(timer);
          close();
        }
      },
      cancel() { fail(new Error('Live audio canceled.')); }
    };
  } catch (cause) {
    fail(cause);
    throw cause;
  }
}
