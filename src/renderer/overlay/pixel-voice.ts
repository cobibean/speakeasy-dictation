import type { WidgetAnimation } from '../../shared/widget-animations';
import type { InkSample } from './ink-signal';
import { PIXEL_SHEETS, type PixelSheet } from './pixel-frames';

const unit = (x: number) => Number.isFinite(x) ? Math.max(0, Math.min(x, 1)) : 0;

export function frameAt(sheet: PixelSheet, ms: number): number {
  for (let i = sheet.timeline.length - 1; i >= 0; i--) {
    if (ms >= sheet.timeline[i][0]) return sheet.timeline[i][1];
  }
  return 0;
}

export interface VoicePose {
  frame: number;
  bars?: number[];
}

// Within each row, cels are ordered from resting to loudest. Accent frames
// differ for dark and bright sounds, and on the falling side of a syllable.
const step = (energy: number, frames: number[]) =>
  frames[Math.round(unit(energy) * (frames.length - 1))];

/** One envelope per hold. It consumes only the existing level and brightness
 * summaries. There is no independent playback clock or audio buffer. */
export class PixelVoice {
  private readonly samples = [0, 0, 0, 0, 0];
  private peak = 0;
  private distance = 0;
  private voiced = false;
  private alternate = false;

  constructor(private readonly id: WidgetAnimation) {}

  update(sample: InkSample, elapsedMs: number): VoicePose {
    const power = unit((sample.level - 0.035) / 0.965);
    const brightness = unit(sample.pitch);
    const dt = Math.min(90, Math.max(0, elapsedMs));
    const history = this.samples;
    const rising = power > history[0] + 0.025;
    const falling = power < history[1] - 0.04;
    if (power > 0.16 && (!this.voiced || (rising && power - history[0] > 0.28))) {
      this.alternate = !this.alternate;
      this.voiced = true;
    }
    if (power < 0.07) this.voiced = false;
    history.pop();
    history.unshift(power);
    this.peak = Math.max(power, this.peak - dt / 340);
    // Only voiced samples move the pen, stitch and reels.
    this.distance += power * dt * (0.012 + brightness * 0.01);
    const bright = brightness >= 0.50;
    const accent = this.alternate !== bright;
    const bars = (count: number, max: number) => history.slice(0, count).map(
      (value, i) => Math.round(max * value * (1 - 0.11 * Math.abs(2 - i)))
    );
    switch (this.id) {
      case 'p3':
        return { frame: step(power, accent ? [14, 9, 4, 5, 6] : [14, 8, 13, 10, 11]) };
      case 't01': { // The pen travels farther with each loud sample.
        if (!power) return { frame: 6 };
        const nib = Math.floor(this.distance) % 12;
        return { frame: power < 0.35 ? step(power / 0.35, [6, 7, 8, 14])
          : nib < 6 ? 7 + nib : step(power, [14, 17, 16, 15, 18]) };
      }
      case 't02':
        return { frame: 5, bars: bars(5, 9) };
      case 't03':
        return { frame: step(power, falling ? [13, 12, 11, 10, 9, 8] :
          accent ? [13, 14, 15, 16, 17, 18] : [13, 6, 7, 8, 19, 20]) };
      case 't04':
        return { frame: step(power, bright ? [5, 6, 7, 8, 11] : [5, 6, 7, 8, 9]) };
      case 't05':
        return { frame: step(power * (0.7 + brightness * 0.3), [5, 7, 9, 15]), bars: bars(4, 3) };
      case 't06':
        return { frame: step(power, falling ? [15, 9, 8, 14, 13] :
          accent ? [15, 10, 11, 12, 6] : [15, 16, 5, 7, 4]) };
      case 't07':
        return { frame: step(power, accent ? [4, 5, 6, 7, 8] : [4, 16, 15, 14, 13]) };
      case 't08':
        return { frame: step(power, bright ? [3, 4, 5] : [3, 6, 7]) };
      case 't09':
        return { frame: step(power, accent ? [5, 6, 7, 14, 16] : [5, 9, 10, 15, 16]) };
      case 't10':
        return { frame: power ? 5 + Math.floor(this.distance) % 12 : 5, bars: bars(5, 3) };
      case 't11':
        return { frame: step(power, falling ? [4, 10, 9, 8, 7, 6] :
          accent ? [4, 5, 6, 13, 14, 15] : [4, 5, 8, 7, 16, 14]) };
      case 't12': {
        const sweep = Math.abs(7 - Math.floor(this.distance) % 14);
        return { frame: 4 + Math.round(power * 8) + (power > 0.12 ? sweep : 0) };
      }
      case 't13':
        return { frame: step(power, accent ? [14, 13, 12, 11, 10] : [14, 7, 8, 9, 10]) };
      case 't14':
        if (this.peak > power + 0.14) {
          return { frame: step(this.peak, this.alternate ? [21, 12, 11, 10, 9, 8] : [21, 20, 19, 18, 17, 16]) };
        }
        return { frame: step(power, this.alternate ? [21, 5, 6, 7, 8] : [21, 13, 14, 15, 16]) };
      case 't15':
        return { frame: step(power, accent ? [20, 5, 6, 7, 8] : [20, 12, 13, 14, 15]) };
    }
  }
}
