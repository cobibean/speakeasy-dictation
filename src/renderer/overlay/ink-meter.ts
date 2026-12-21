import { InkSignal, type InkSample } from './ink-signal';

const FRAME_MS = 1000 / 30;

/** A passive, optional branch of the recorder's stream. Never route it to the speakers. */
export function startInkMeter(
  stream: MediaStream,
  onSample: (sample: InkSample) => void,
  meterSource?: MediaStreamAudioSourceNode
): () => void {
  let stopped = false;
  let frame: number | undefined;
  let track: MediaStreamTrack | undefined;
  let motion: MediaQueryList | undefined;
  let ownedContext: AudioContext | undefined;
  let source: MediaStreamAudioSourceNode | undefined;
  let analyser: AnalyserNode | undefined;
  let waveform: Float32Array<ArrayBuffer> | undefined;

  const stop = () => {
    if (stopped) return;
    stopped = true;
    if (frame !== undefined) cancelAnimationFrame(frame);
    motion?.removeEventListener('change', stop);
    track?.removeEventListener('ended', stop);
    waveform?.fill(0);
    // Never disconnect the PCM worklet or close its AudioContext. It may still
    // be flushing the last syllable after the key is released.
    if (source && analyser) {
      try { source.disconnect(analyser); } catch { /* Already disconnected. */ }
    }
    try { void ownedContext?.close().catch(() => undefined); } catch { /* Best effort. */ }
  };

  const begin = (firstFrame: number) => {
    if (meterSource) {
      source = meterSource;
    } else {
      // Batch captures have no PCM graph. Reuse the exact recorder stream.
      ownedContext = new AudioContext();
      if (ownedContext.state === 'suspended') void ownedContext.resume().catch(stop);
      source = ownedContext.createMediaStreamSource(stream);
    }
    const context = source.context;
    const tap = context.createAnalyser();
    analyser = tap;
    tap.fftSize = context.sampleRate <= 16_000 ? 512 : 1024;
    const samples = new Float32Array(tap.fftSize);
    waveform = samples;
    source.connect(tap);
    const signal = new InkSignal();
    let last: number | undefined;
    const tick = (now: number) => {
      if (stopped) return;
      if (track?.readyState === 'ended' || context.state === 'closed') return stop();
      try {
        const elapsed = last === undefined ? FRAME_MS : now - last;
        if (elapsed >= FRAME_MS - 0.5) {
          last = now;
          tap.getFloatTimeDomainData(samples);
          onSample(signal.update(samples, context.sampleRate, elapsed / 1000));
        }
        if (!stopped) frame = requestAnimationFrame(tick);
      } catch {
        stop();
      }
    };
    tick(firstFrame);
  };

  try {
    motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    track = stream.getAudioTracks()[0];
    if (motion.matches || !track || track.readyState !== 'live') return stop;
    motion.addEventListener('change', stop);
    track.addEventListener('ended', stop);
    // A tap released before the first paint needs no Web Audio setup. No
    // visual work or context resume delays recorder startup.
    frame = requestAnimationFrame(now => {
      if (stopped || track?.readyState !== 'live') return stop();
      try { begin(now); } catch { stop(); }
    });
  } catch {
    stop();
  }
  return stop;
}
