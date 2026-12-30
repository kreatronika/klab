/**
 * Fade curves: sorted points in the unit square (x = position, y = coverage), read linearly or as a
 * monotone cubic (Fritsch-Carlson), so a curve never overshoots between its points.
 */
export interface Pt { x: number; y: number }
export type CurveMode = 'smooth' | 'linear';
export interface Curve { pts: Pt[]; mode: CurveMode }

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** The curve's value at `x`; flat before the first point and after the last. */
export function evalCurve(c: Curve, x: number): number {
  const p = c.pts;
  const n = p.length;
  if (n === 0) return 0;
  if (n === 1 || x <= p[0].x) return clamp01(p[0].y);
  if (x >= p[n - 1].x) return clamp01(p[n - 1].y);
  let i = 0;
  while (i < n - 2 && x > p[i + 1].x) i++;
  const dx = Math.max(1e-6, p[i + 1].x - p[i].x);
  const t = (x - p[i].x) / dx;
  if (c.mode === 'linear') return clamp01(p[i].y + (p[i + 1].y - p[i].y) * t);
  const m = tangents(p);
  const t2 = t * t;
  const t3 = t2 * t;
  return clamp01(
    (2 * t3 - 3 * t2 + 1) * p[i].y + (t3 - 2 * t2 + t) * dx * m[i] +
    (-2 * t3 + 3 * t2) * p[i + 1].y + (t3 - t2) * dx * m[i + 1],
  );
}

function tangents(p: Pt[]): number[] {
  const n = p.length;
  const dx: number[] = [];
  const s: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(Math.max(1e-6, p[i + 1].x - p[i].x));
    s.push((p[i + 1].y - p[i].y) / dx[i]);
  }
  const m = new Array<number>(n).fill(0);
  m[0] = s[0];
  m[n - 1] = s[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (s[i - 1] * s[i] <= 0) continue;
    const w1 = 2 * dx[i] + dx[i - 1];
    const w2 = dx[i] + 2 * dx[i - 1];
    m[i] = (w1 + w2) / (w1 / s[i - 1] + w2 / s[i]);
  }
  return m;
}

/** The curve sampled into `n` values over x = 0..1. */
export function makeLut(c: Curve, n = 512): Float32Array {
  const lut = new Float32Array(n);
  for (let i = 0; i < n; i++) lut[i] = evalCurve(c, i / (n - 1));
  return lut;
}

export function sampleLut(lut: Float32Array, x: number): number {
  const f = clamp01(x) * (lut.length - 1);
  const i = Math.floor(f);
  if (i >= lut.length - 1) return lut[lut.length - 1];
  return lut[i] + (lut[i + 1] - lut[i]) * (f - i);
}

const fromFn = (fn: (u: number) => number, xs: number[]): Pt[] => xs.map((x) => ({ x, y: fn(x) }));

/** Named starting points. All run from full coverage at 0 to none at 1. */
export const CURVE_PRESETS: { id: string; label: string; curve: Curve }[] = [
  { id: 'linear', label: 'Linear', curve: { mode: 'linear', pts: [{ x: 0, y: 1 }, { x: 1, y: 0 }] } },
  { id: 'soft', label: 'Soft', curve: { mode: 'smooth', pts: [{ x: 0, y: 1 }, { x: 0.3, y: 0.86 }, { x: 0.7, y: 0.14 }, { x: 1, y: 0 }] } },
  { id: 'sharp', label: 'Sharp', curve: { mode: 'linear', pts: [{ x: 0, y: 1 }, { x: 0.44, y: 1 }, { x: 0.56, y: 0 }, { x: 1, y: 0 }] } },
  { id: 'short', label: 'Short', curve: { mode: 'smooth', pts: [{ x: 0, y: 1 }, { x: 0.08, y: 1 }, { x: 0.5, y: 0 }, { x: 1, y: 0 }] } },
  // The session's variant D (p = 0.5): a steep drop, then a long thin tail.
  { id: 'tail', label: 'Tail', curve: { mode: 'smooth', pts: fromFn((u) => 1 - Math.sqrt(u), [0, 0.04, 0.14, 0.34, 0.64, 1]) } },
  // Variant B (p = 3): full near the start, fading faster and faster.
  { id: 'late', label: 'Late', curve: { mode: 'smooth', pts: fromFn((u) => 1 - u ** 3, [0, 0.3, 0.55, 0.75, 0.9, 1]) } },
];

export const cloneCurve = (c: Curve): Curve => ({ mode: c.mode, pts: c.pts.map((p) => ({ ...p })) });
export const presetCurve = (id: string): Curve => cloneCurve((CURVE_PRESETS.find((p) => p.id === id) ?? CURVE_PRESETS[0]).curve);
