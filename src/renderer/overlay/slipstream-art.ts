export type SlipstreamPhase = 'hold' | 'processing' | 'done';
export interface SlipstreamSignal {
  level: number;
  pitch: number;
}

export const SLIPSTREAM_WIDTH = 118;
export const SLIPSTREAM_HEIGHT = 32;

interface Frame extends SlipstreamSignal {
  phase: SlipstreamPhase;
  now: number; // Monotonic milliseconds, as supplied by requestAnimationFrame.
  reduced: boolean;
  dark: boolean;
}

interface TrailPoint {
  time: number;
  y: number;
  pressure: number;
}

const clamp = (n: number) => Math.max(0, Math.min(1, n));
const ease = (n: number) => clamp(n) ** 2 * (3 - 2 * clamp(n));
const planeX = SLIPSTREAM_WIDTH - 22;
const origin = SLIPSTREAM_HEIGHT * 0.55;

function aircraft(
  ctx: CanvasRenderingContext2D,
  y: number,
  tilt: number,
  bank: number,
  dark: boolean
) {
  ctx.save();
  ctx.translate(planeX, y);
  ctx.rotate(tilt);
  ctx.lineJoin = 'round';
  const top = -6.8 - bank;
  const bottom = 7.2 - bank;

  function fold(color: string, outline: boolean, ...points: number[]) {
    ctx.beginPath();
    ctx.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    if (outline) {
      ctx.strokeStyle = dark ? '#20394d' : '#21435d';
      ctx.lineWidth = 0.88;
      ctx.stroke();
    }
  }

  // Far wing, folded keel, near wing, then the red airmail stripe.
  fold('#fff3d6', true, -14, top, 15, -1, -6.3, 0.7);
  fold(dark ? '#84c8e8' : '#3b7399', true, -6.3, 0.2, 15, -1, -3.1, 7.1);
  fold('#fffdf3', true, -4.6, 2.3, 15, -1, -11.7, bottom);
  fold('#ef4d28', false, -11, top + 1.1, -7.9, top + 1.6, -2.3, -0.5, -5.2, -0.5);
  fold('#fa532a', false, -3.1, 2.84, 0.1, 2.2, -4.1, bottom - 1.65, -7.9, bottom - 1.04);
  ctx.restore();
}

function glint(ctx: CanvasRenderingContext2D, age: number, dark: boolean, reduced: boolean) {
  const r = reduced ? 2.6 : 3.6 * ease(age / 0.075) * (1 - ease((age - 0.13) / 0.22));
  ctx.translate(planeX + 6, origin - 11);
  ctx.fillStyle = dark ? '#ffd98a' : '#da7717';
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.3);
  ctx.quadraticCurveTo(0, 0, r, 0);
  ctx.quadraticCurveTo(0, 0, 0, r * 1.3);
  ctx.quadraticCurveTo(0, 0, -r, 0);
  ctx.quadraticCurveTo(0, 0, 0, -r * 1.3);
  ctx.fill();
}

// Each mounted canvas owns its flight. Only the recent shape of the ink is kept.
export function createSlipstreamPainter() {
  const wake: TrailPoint[] = [];
  const bottom = new Float64Array(2 * 49);
  let previousPhase: SlipstreamPhase | undefined;
  let began = 0;
  let changed = 0;
  let last = 0;
  let altitude = 0;
  let angle = 0;
  let pressure = 0;

  // Return false when the current phase can leave its last frame on screen.
  return function paint(ctx: CanvasRenderingContext2D, frame: Frame): boolean {
    const { phase, now, dark, reduced } = frame;
    const flying = phase === 'hold';
    if (phase !== previousPhase) {
      if (flying || !previousPhase) {
        wake.length = 0;
        altitude = angle = pressure = 0;
        began = last = now;
      }
      previousPhase = phase;
      changed = now;
    }
    const age = (now - changed) / 1000;
    const t = (now - began) / 1000;
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
    last = now;

    const level = reduced ? 0.24 : clamp(frame.level);
    const pitch = reduced ? 0.5 : clamp(frame.pitch);
    const voice = flying ? clamp((level - 0.025) * 1.44) : 0;
    const lift = voice * (3.2 + pitch * 2.2);
    const former = altitude;
    const response = 1 - Math.exp(-dt * 19);
    altitude += (lift - altitude) * response;
    pressure += (voice - pressure) * response;
    angle += (Math.max(-0.22, Math.min(0.2, (former - altitude) * 0.5)) - angle) * response;
    const drift = reduced ? 0 : altitude + pressure * 1.7 * Math.sin(t * 9 + pitch);
    const y = origin - drift;
    const tilt = reduced ? -0.17 : -0.13 + angle - pressure * 0.105;
    const tail = planeX - 6.1 * Math.cos(tilt);
    const trailY = y - 6.1 * Math.sin(tilt);
    const resolved = flying ? 0 : reduced || phase === 'done' ? 1 : ease(age / 0.26);

    wake.push({ time: t, y: trailY, pressure });
    while (wake.length > 2 && (wake[1].time < t - 0.8 || wake.length > 128)) wake.shift();

    ctx.clearRect(0, 0, SLIPSTREAM_WIDTH, SLIPSTREAM_HEIGHT);
    ctx.save();
    if (!reduced) {
      ctx.globalAlpha = phase === 'done' ? clamp((0.36 - age) / 0.14) : 0.55 + 0.45 * clamp(t / 0.085);
    }

    // Interpolate by time so a 740 ms stroke spans the same distance at every refresh rate.
    const head = 4 + 32 * resolved;
    const baseline = origin + 0.8;
    let j = 0;
    ctx.beginPath();
    for (let i = 0; i <= 48; i++) {
      const u = i / 48;
      const then = t - (1 - u) * 0.74;
      while (j < wake.length - 1 && wake[j + 1].time <= then) j++;
      const a = wake[j];
      const b = wake[j + 1] ?? a;
      const k = clamp((then - a.time) / Math.max(0.001, b.time - a.time));
      const ink = reduced ? voice : a.pressure + (b.pressure - a.pressure) * k;
      const height = reduced ? baseline : a.y + (b.y - a.y) * k;
      const px = head + u * (tail - head);
      const py = baseline + (height - baseline) * ease(u * 5) * (1 - resolved)
        + Math.sin(u * 2 * Math.PI) * (0.53 + ink * 1.85) * (1 - resolved);
      const width = (0.54 + ink * 0.61) * ease(u * 4) * (1 - resolved * 0.37);
      ctx.lineTo(px, py - width);
      bottom[i * 2] = px;
      bottom[i * 2 + 1] = py + width;
    }
    for (let i = bottom.length - 2; i >= 0; i -= 2) ctx.lineTo(bottom[i], bottom[i + 1]);
    ctx.closePath();
    ctx.fillStyle = dark ? '#96d8fa' : '#22547c';
    ctx.strokeStyle = dark ? 'rgba(5,32,48,.55)' : 'rgba(255,251,239,.72)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fill();
    aircraft(ctx, y, tilt, reduced ? 0 : pressure * 1.4, dark);
    if (phase === 'done') glint(ctx, age, dark, reduced);
    ctx.restore();

    return !reduced && (flying || age < (phase === 'processing' ? 0.3 : 0.36));
  };
}
