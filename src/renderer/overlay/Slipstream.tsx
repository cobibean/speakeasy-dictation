import { useLayoutEffect, useRef, type JSX, type RefObject } from 'react';
import {
  createSlipstreamPainter,
  SLIPSTREAM_HEIGHT,
  SLIPSTREAM_WIDTH,
  type SlipstreamPhase,
  type SlipstreamSignal
} from './slipstream-art';

interface SlipstreamProps {
  phase: SlipstreamPhase;
  signal: RefObject<SlipstreamSignal>;
  reducedMotion?: boolean;
}

export function Slipstream({ phase, signal, reducedMotion = false }: SlipstreamProps): JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const painterRef = useRef<ReturnType<typeof createSlipstreamPainter> | null>(null);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const paint = painterRef.current ??= createSlipstreamPainter();
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const appearance = window.matchMedia('(prefers-color-scheme: dark)');
    let pending = 0;
    let last = -Infinity;

    const draw = (now: number) => {
      if (now - last >= 1000 / 45 - 1) {
        last = now;
        const animate = paint(ctx, {
          now,
          phase,
          level: signal.current.level,
          pitch: signal.current.pitch,
          reduced: reducedMotion || motion.matches,
          dark: appearance.matches
        });
        if (!animate) return;
      }
      pending = window.requestAnimationFrame(draw);
    };

    const refresh = () => {
      window.cancelAnimationFrame(pending);
      const ratio = Math.min(3, Math.max(2, window.devicePixelRatio));
      const width = Math.round(SLIPSTREAM_WIDTH * ratio);
      const height = Math.round(SLIPSTREAM_HEIGHT * ratio);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      ctx.setTransform(width / SLIPSTREAM_WIDTH, 0, 0, height / SLIPSTREAM_HEIGHT, 0, 0);
      last = -Infinity;
      draw(performance.now());
    };

    refresh();
    motion.addEventListener('change', refresh);
    appearance.addEventListener('change', refresh);
    window.addEventListener('resize', refresh);
    return () => {
      window.cancelAnimationFrame(pending);
      motion.removeEventListener('change', refresh);
      appearance.removeEventListener('change', refresh);
      window.removeEventListener('resize', refresh);
    };
  }, [phase, signal, reducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        display: 'block',
        pointerEvents: 'none',
        width: SLIPSTREAM_WIDTH,
        height: SLIPSTREAM_HEIGHT
      }}
    />
  );
}
