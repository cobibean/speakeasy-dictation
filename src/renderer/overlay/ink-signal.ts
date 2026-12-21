export type InkSample = { level: number; pitch: number };

function follow(current: number, target: number, dt: number, seconds: number): number {
  return current + (target - current) * (1 - Math.exp(-dt / seconds));
}

/** One per hold. Only the noise estimate and two visual cues survive a frame. */
export class InkSignal {
  private floor = 0.0007;
  private ceiling = 0.2;
  private level = 0;
  private pitch = 0.5;

  update(samples: Float32Array, sampleRate: number, dt: number): InkSample {
    const elapsed = Number.isFinite(dt) ? Math.max(0, dt) : 0;
    const count = samples.length;
    let sum = 0;
    let power = 0;
    let changes = 0;
    for (let i = 0; i < count; i++) {
      const x = samples[i];
      sum += x;
      power += x * x;
      if (i > 0) changes += (x - samples[i - 1]) ** 2;
    }

    // Subtract DC so a constant offset doesn't animate an otherwise quiet mic.
    const variance = count > 1 ? power / count - (sum / count) ** 2 : 0;
    const rms = Number.isFinite(variance) ? Math.sqrt(Math.max(0, variance)) : 0;

    // Learn quiet room noise slowly and forget it quickly in a quieter gap.
    // Keep ordinary syllables from driving up the threshold for the next word.
    if (rms < 0.01) {
      const quiet = Math.max(0.00045, Math.min(0.006, rms));
      this.floor = follow(this.floor, quiet, elapsed, quiet < this.floor ? 0.08 : 1.2);
    }
    const audible = Math.max(0, rms - 1.5 * this.floor);
    // A close or boosted mic can exceed the normal range for an entire
    // phrase. Preserve the differences between its syllables. This gain is
    // visual only, and relaxes towards the usual scale between phrases.
    this.ceiling = Math.max(audible, follow(this.ceiling, 0.2, elapsed, 2));
    const compression = 30 * (0.2 / this.ceiling);
    const target = Math.log1p(compression * (audible / this.ceiling)) / Math.log1p(compression);
    this.level = follow(this.level, target, elapsed, target > this.level ? 0.02 : 0.055);

    // "pitch" is a brightness cue. Compare the RMS of successive changes with
    // the signal itself, compensating for the spacing of samples.
    let brightness = 0.5;
    if (target > 0 && Number.isFinite(sampleRate) && sampleRate > 0) {
      const slope = Math.sqrt(changes / (count - 1)) / rms;
      const frequency = slope * sampleRate / (2 * Math.PI);
      // Fade toward neutral near the floor so faint hiss can't steer the art.
      const strength = Math.min(1, target / 0.1);
      brightness += (frequency / (frequency + 750) - 0.5) * strength;
    }
    this.pitch = follow(this.pitch, brightness, elapsed, 0.06);
    if (target === 0 && this.level < 0.003) {
      this.level = 0;
      this.pitch = 0.5;
    }
    return { level: this.level, pitch: this.pitch };
  }
}
