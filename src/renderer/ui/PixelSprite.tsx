import { useLayoutEffect, useRef, type RefObject } from 'react';
import { FLIGHT_BACK_MS, FLIGHT_OUT_MS } from '../../shared/quiet-widget-layout';
import type { WidgetAnimation } from '../../shared/widget-animations';
import type { InkSample } from '../overlay/ink-signal';
import { PIXEL_SHEETS, type PixelSheet } from '../overlay/pixel-frames';
import { frameAt, PixelVoice, type VoicePose } from '../overlay/pixel-voice';
import { useReducedMotion } from './use-reduced-motion';

interface PixelProps {
  animation: WidgetAnimation;
  pose: 'plane' | 'preview' | 'listening' | 'hold' | 'processing' | 'done';
  signal?: RefObject<InkSample>;
  className?: string;
  scale?: number;
  reducedMotion?: boolean;
}

function paint(ctx: CanvasRenderingContext2D, sheet: PixelSheet, { frame, bars }: VoicePose) {
  const [left, top, grid] = sheet.frames[frame];
  const rect = (color: number, x: number, y: number, width: number, height: number) => {
    ctx.fillStyle = sheet.colors[color];
    ctx.fillRect(x + left, y + top, width, height);
  };
  ctx.clearRect(0, 0, 40, 28);
  grid.split('/').forEach((row, y) => {
    for (let x = 0; x < row.length;) {
      const first = x++;
      while (row[x] === row[first]) x++;
      if (row[first] !== '.') rect(Number(row[first]), first, y, x - first, 1);
    }
  });
  // Redraw the five most recent audio levels inside the original artwork.
  if (bars && sheet === PIXEL_SHEETS.t02) {
    bars.forEach((n, i) => {
      const h = n + 2, x = 3 + i * 4, y = 7 - Math.floor(h / 2);
      rect([4, 5, 3, 5, 4][i], x, y, 2, h);
      if (h > 3) rect(0, x, y + h - 1, 2, 1);
    });
  } else if (bars && sheet === PIXEL_SHEETS.t05) {
    bars.forEach((n, i) => {
      const x = 3 + i * 3;
      rect(0, x, 8, 2, 7);
      rect(6, x, 11 - n, 2, 2 * n + 1);
      if (n) rect(4, x, 11 + n, 2, 1);
    });
  } else if (bars && sheet === PIXEL_SHEETS.t10) {
    bars.forEach((n, i) => {
      const x = 8 + 2 * i;
      rect(0, x, 5, 1, 7);
      rect(5, x, 8 - n, 1, 2 * n + 1);
      if (n === 3) { rect(4, x, 5, 1, 1); rect(4, x, 11, 1, 1); }
    });
  }
}

export function PixelSprite({ animation, pose, signal, className, scale = 1, reducedMotion }: PixelProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduce = useReducedMotion() || reducedMotion;
  useLayoutEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const sheet = PIXEL_SHEETS[animation];
    const voice = new PixelVoice(animation);
    const start = performance.now();
    let last = start, timer = 0, previous = '';
    const tick = () => {
      const now = performance.now();
      const age = now - start;
      let next: VoicePose = { frame: 0 };
      let delay = 0;
      if (pose === 'listening' || ((pose === 'preview' || pose === 'hold') && reduce)) {
        next.frame = frameAt(sheet, sheet.still);
      } else if (pose === 'preview') {
        const duration = sheet.timeline[sheet.timeline.length - 1][0];
        next.frame = frameAt(sheet, age < duration ? age : sheet.still);
        if (age < duration) delay = 24;
      } else if (pose === 'hold') {
        const sample = signal?.current;
        if (age < FLIGHT_OUT_MS) {
          // Fly as a dart before unfolding next to the pointer.
          next.frame = frameAt(sheet, sheet.start * Math.max(0, (age / FLIGHT_OUT_MS - 0.44) / 0.56));
          delay = 19;
        } else {
          next = voice.update(sample ?? { level: 0, pitch: 0.5 }, now - last);
          if (signal) delay = 33;
        }
      } else if (pose === 'processing' && !reduce && age < FLIGHT_BACK_MS * 0.54) {
        next.frame = frameAt(sheet, sheet.end + (sheet.rest - sheet.end) * age / (FLIGHT_BACK_MS * 0.54));
        delay = 19;
      }
      const key = next.frame + '/' + (next.bars?.join('') ?? '');
      if (previous !== key) {
        paint(ctx, sheet, next);
        previous = key;
      }
      last = now;
      if (delay) timer = window.setTimeout(tick, delay);
    };
    tick();
    return () => window.clearTimeout(timer);
  }, [animation, pose, reduce, signal]);

  return <canvas ref={ref} aria-hidden="true" width={40} height={28} className={className}
    data-animation={animation} data-pose={pose} style={{
      display: 'block', pointerEvents: 'none', imageRendering: 'pixelated',
      width: 40 * scale, height: 28 * scale, flexShrink: 0,
      filter: 'drop-shadow(0 0 0.65px rgba(255,254,232,.88))'
    }} />;
}
