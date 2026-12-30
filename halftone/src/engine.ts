/**
 * The halftone engine: a coverage field sampled on a lattice, each sample drawn as a shape whose area
 * matches its coverage. Returns one SVG path string per layer; the preview and the export both use them.
 * No DOM here, so it runs in tests.
 */
import { makeLut, sampleLut } from './curve';
import type { GridType, ShapeType, ShapeXform, State } from './state';

export interface Layer { id: string; color: string; d: string }
/** A signed distance to the logo in canvas units (mm): negative inside. */
export interface Field { sample(x: number, y: number): number }
/**
 * `px`, `py`: the pitches shapes are sized from. Points are placed at (i·px, j·ry), put through
 * x = a·u + b·v, y = d·v, then turned by `angle`: when the grid follows the shape, the lattice is
 * stretched and skewed with it and its rows make room for the elongation, so tone and tiling hold.
 * `turn` is the part of `angle` that comes from the shape's skew along y, not from the grid's rotation.
 */
export interface Lattice {
  kind: GridType; px: number; py: number; stagger: boolean; angle: number;
  ry: number; a: number; b: number; d: number; turn: number;
}
type Pitch = Pick<Lattice, 'kind' | 'px' | 'py' | 'stagger'>;

/** Samples under this coverage are not drawn. */
export const EPS = 0.004;
export const MAX_DOTS = 320_000;

const SQRT3 = Math.sqrt(3);
const r2 = (n: number) => Math.round(n * 100) / 100;

type V2 = [number, number];

/**
 * The shape's two skews as slopes: x gains `tx`·y and y gains `ty`·x, both at once. Together they
 * are held short of the point where the shape would fold flat.
 */
export function shear(t: ShapeXform): V2 {
  const tx = Math.tan((t.skew * Math.PI) / 180);
  const ty = Math.tan(((t.skewY || 0) * Math.PI) / 180);
  const k = tx * ty > 0.9 ? Math.sqrt(0.9 / (tx * ty)) : 1;
  return [tx * k, ty * k];
}

/**
 * The lattice basis nearest to e1, e2 that repeats over a w × h tile: both tile edges become whole
 * sums of the basis vectors. Null when the tile is too small to hold one.
 */
function snapBasis(e1: V2, e2: V2, w: number, h: number): { e1: V2; e2: V2 } | null {
  const det0 = e1[0] * e2[1] - e2[0] * e1[1];
  // The tile edges in lattice coordinates; each entry is rounded down or up, the closest fit wins.
  const m = [(e2[1] * w) / det0, (-e2[0] * h) / det0, (-e1[1] * w) / det0, (e1[0] * h) / det0];
  const n1 = e1[0] * e1[0] + e1[1] * e1[1];
  const n2 = e2[0] * e2[0] + e2[1] * e2[1];
  let best: { e1: V2; e2: V2 } | null = null;
  let bestErr = Infinity;
  for (let mask = 0; mask < 16; mask++) {
    const [m11, m12, m21, m22] = m.map((v, i) => (mask & (1 << i) ? Math.ceil(v) : Math.floor(v)));
    const det = m11 * m22 - m12 * m21;
    if (det <= 0) continue;
    const f1: V2 = [(w * m22) / det, (-h * m21) / det];
    const f2: V2 = [(-w * m12) / det, (h * m11) / det];
    const err = ((f1[0] - e1[0]) ** 2 + (f1[1] - e1[1]) ** 2) / n1 + ((f2[0] - e2[0]) ** 2 + (f2[1] - e2[1]) ** 2) / n2;
    if (err < bestErr) { bestErr = err; best = { e1: f1, e2: f2 }; }
  }
  return best;
}

/**
 * The lattice for the state. Seamless snaps it so it repeats over the tile and drops the lattice's
 * skew: unturned, the pitches divide the tile (an even row count when staggered); turned, the angle
 * and the pitches move to the nearest lattice that repeats (lines: the nearest angle and row pitch).
 */
export function latticeFor(s: State): Lattice {
  const { type, cell, shape } = s.grid;
  const { w, h, seamless } = s.canvas;
  const t = s.xform;
  const follow = t.follow && shape !== 'line';
  const stagger = type !== 'square';
  let px = cell;
  let py = type === 'square' ? cell : type === 'diag' ? cell / 2 : (cell * SQRT3) / 2;
  // Stretch then skew is a turn (by the skew along y) times a stretch with a lean: the lattice takes
  // exactly the shape's own map. A seamless tile keeps the stretch only.
  const [tx, ty] = follow && !seamless ? shear(t) : [0, 0];
  const turn = Math.atan(ty);
  const a = follow ? t.sx * Math.hypot(1, ty) : 1;
  const d = follow ? t.sy * Math.cos(turn) * (1 - tx * ty) : 1;
  const b = follow ? t.sy * (tx * Math.cos(turn) + Math.sin(turn)) : 0;
  // Rows move apart by the straight part an elongated shape gains at full coverage.
  const full = follow && t.elongate > 0 ? shapeSize(shape, { kind: type, px, py, stagger }, 1) * (shape === 'square' ? 0.5 : 1) : 0;
  const grow = 1 + (2 * t.elongate * full) / py;
  let angle = (s.grid.angle * Math.PI) / 180;
  let lean = b;
  if (seamless && shape === 'line' && angle !== 0) {
    // Rows cross each tile edge a whole number of times.
    let m = Math.round((w * Math.sin(angle)) / py);
    const n = Math.round((h * Math.cos(angle)) / py);
    if (!m && !n) m = Math.sign(angle) || 1;
    angle = Math.atan2(m / w, n / h);
    py = 1 / Math.hypot(m / w, n / h);
  } else if (seamless && angle !== 0) {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const ex = stagger ? (a * px) / 2 : 0;
    const ey = d * py * grow;
    const fit = snapBasis([a * px * cos, a * px * sin], [ex * cos - ey * sin, ex * sin + ey * cos], w, h)
      ?? { e1: [w, 0] as V2, e2: [0, h] as V2 };
    angle = Math.atan2(fit.e1[1], fit.e1[0]);
    px = Math.hypot(fit.e1[0], fit.e1[1]) / a;
    const c = Math.cos(angle);
    const sn = Math.sin(angle);
    const ry = (-fit.e2[0] * sn + fit.e2[1] * c) / d;
    py = ry / grow;
    // What is left of the fit is a slight lean of the rows.
    lean = (fit.e2[0] * c + fit.e2[1] * sn - (stagger ? (a * px) / 2 : 0)) / ry;
  } else if (seamless) {
    px = w / Math.max(1, Math.round(w / (a * px))) / a;
    let rows = Math.max(1, Math.round(h / (d * py * grow)));
    if (stagger && rows % 2) rows++;
    py = h / (rows * d * grow);
  }
  return { kind: type, px, py, stagger, angle: angle + turn, ry: py * grow, a, b: lean, d, turn };
}

export function estimateDots(s: State, l: Lattice): number {
  const n = (s.canvas.w * s.canvas.h) / (l.a * l.px * l.d * l.ry);
  return Math.round(s.logo.show && s.logo.blend === 'offset' ? n * 2 : n);
}

/**
 * Size of a shape for a coverage (area formulas from the session notes, generalised to the cell area):
 * circle = radius, square = side, diamond = half diagonal, hexagon = circumradius.
 */
export function shapeSize(shape: ShapeType, l: Pitch, cov: number): number {
  const c = l.px;
  const area = l.px * l.py;
  cov = cov < 0 ? 0 : cov > 1 ? 1 : cov;
  switch (shape) {
    case 'circle': {
      const side = Math.hypot(l.px / 2, l.py);
      const touch = (l.stagger ? Math.min(l.px, side) : Math.min(l.px, l.py)) / 2;
      // Full cover: the far corner of a cell (staggered: the circumradius of a lattice triangle).
      const full = l.stagger ? (l.px * side * side) / (2 * l.px * l.py) : Math.hypot(l.px, l.py) / 2;
      const covTouch = Math.min(0.999, (Math.PI * touch * touch) / area);
      if (cov <= covTouch) return Math.sqrt((cov * area) / Math.PI);
      return touch + ((full - touch) * (cov - covTouch)) / (1 - covTouch);
    }
    case 'square':
      // On the 45° grid squares meet corner to corner at 50% (a checkerboard); past it the gaps shrink.
      if (l.kind === 'diag') return cov <= 0.5 ? Math.sqrt(cov * area) : c - Math.sqrt((1 - cov) * area);
      if (l.kind === 'hex') return Math.sqrt(cov * area) * (1 + 0.08 * cov);
      return Math.sqrt(cov * area);
    case 'diamond':
      if (l.kind === 'diag') return Math.sqrt((cov * area) / 2);
      if (l.kind === 'hex') return Math.sqrt((cov * area) / 2) * (1 + 0.2 * cov ** 3);
      return cov <= 0.5 ? Math.sqrt((cov * area) / 2) : c - Math.sqrt(((1 - cov) * area) / 2);
    case 'hexagon': {
      const r = Math.sqrt((cov * area) / (1.5 * SQRT3));
      return l.kind === 'hex' ? r : r * (1 + 0.35 * cov ** 3);
    }
    case 'line':
      return cov * l.py;
  }
}

type Emit = (x: number, y: number, size: number) => string;

/** One path command of a unit shape: its letter and its points as flat x, y pairs. */
export interface Cmd { c: 'M' | 'L' | 'C'; p: number[] }

/** Circle quarter as a cubic. */
const K = 0.5522847498;

/**
 * A shape at size 1, centred on the origin (y down). `elongate` pulls the top and bottom halves apart
 * by that share of the shape's height: the ends keep their form (a diamond's and a hexagon's apex
 * angles stay), the sides between them run straight, and a circle becomes a capsule.
 */
export function unitShape(shape: ShapeType, elongate: number): Cmd[] {
  const e = Math.max(0, elongate);
  if (shape === 'circle') {
    const h = e;
    const cmds: Cmd[] = [{ c: 'M', p: [1, -h] }];
    if (h) cmds.push({ c: 'L', p: [1, h] });
    cmds.push({ c: 'C', p: [1, h + K, K, 1 + h, 0, 1 + h] }, { c: 'C', p: [-K, 1 + h, -1, h + K, -1, h] });
    if (h) cmds.push({ c: 'L', p: [-1, -h] });
    cmds.push({ c: 'C', p: [-1, -h - K, -K, -1 - h, 0, -1 - h] }, { c: 'C', p: [K, -1 - h, 1, -h - K, 1, -h] });
    return cmds;
  }
  let verts: [number, number][];
  if (shape === 'square') verts = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
  else if (shape === 'diamond') verts = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  else verts = Array.from({ length: 6 }, (_, k) => { const a = ((60 * k - 90) * Math.PI) / 180; return [Math.cos(a), Math.sin(a)] as [number, number]; });
  if (e) {
    const h = e * (shape === 'square' ? 0.5 : 1);
    const out: [number, number][] = [];
    verts.forEach(([x, y], i) => {
      if (Math.abs(y) > 1e-9) { out.push([x, y + Math.sign(y) * h]); return; }
      // A vertex on the midline splits in two, in the direction of travel.
      const fromTop = verts[(i + verts.length - 1) % verts.length][1] < 0;
      out.push([x, fromTop ? -h : h], [x, fromTop ? h : -h]);
    });
    verts = out;
  }
  return verts.map(([x, y], i) => ({ c: i ? 'L' : 'M', p: [x, y] }) as Cmd);
}

/** The unit shape as drawn: stretched, then skewed, then turned (with the grid). A dot's size scales it. */
function shapeCmds(shape: ShapeType, t: ShapeXform, gridAngle: number): Cmd[] {
  const [tx, ty] = shear(t);
  const angle = gridAngle + (t.rot * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return unitShape(shape, t.elongate).map((cmd) => {
    const p = cmd.p.slice();
    for (let i = 0; i < p.length; i += 2) {
      const u = t.sx * p[i] + tx * t.sy * p[i + 1];
      const v = ty * t.sx * p[i] + t.sy * p[i + 1];
      p[i] = u * cos - v * sin;
      p[i + 1] = u * sin + v * cos;
    }
    return { c: cmd.c, p };
  });
}

const pt = (x: number, y: number) => `${r2(x)},${r2(y)}`;

/**
 * The join between a convex shape and its copy moved by (vx, vy): the band between the shape's two
 * outermost points across the move. With the copy it covers everything the shape sweeps over. It
 * runs the same way round as the shape, so the two fill as one under the nonzero rule.
 */
function joiner(cmds: Cmd[], vx: number, vy: number): Emit {
  const pts = outlinePts(cmds);
  let hi = pts[0], lo = pts[0], area = 0;
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length];
    area += p[0] * q[1] - q[0] * p[1];
    const side = p[1] * vx - p[0] * vy;
    if (side > hi[1] * vx - hi[0] * vy) hi = p;
    if (side < lo[1] * vx - lo[0] * vy) lo = p;
  });
  const [a, b] = area > 0 ? [hi, lo] : [lo, hi];
  return (x, y, size) => {
    const ax = x + a[0] * size, ay = y + a[1] * size, bx = x + b[0] * size, by = y + b[1] * size;
    return `M${pt(ax, ay)}L${pt(bx, by)} ${pt(bx + vx, by + vy)} ${pt(ax + vx, ay + vy)}z`;
  };
}

/** A shape's outline as points, curves cut into short chords. */
function outlinePts(cmds: Cmd[]): V2[] {
  const pts: V2[] = [];
  let cx = 0, cy = 0;
  for (const { c, p } of cmds) {
    if (c === 'C') {
      for (let k = 1; k <= 16; k++) {
        const s = k / 16, r = 1 - s;
        pts.push([
          r * r * r * cx + 3 * r * r * s * p[0] + 3 * r * s * s * p[2] + s * s * s * p[4],
          r * r * r * cy + 3 * r * r * s * p[1] + 3 * r * s * s * p[3] + s * s * s * p[5],
        ]);
      }
    } else pts.push([p[0], p[1]]);
    cx = p[p.length - 2]; cy = p[p.length - 1];
  }
  return pts;
}

/** The distance from a unit shape's centre to its nearest edge: growing its size by s / this moves every edge out by about s. */
function inradius(cmds: Cmd[]): number {
  const pts = outlinePts(cmds);
  let least = Infinity;
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (len > 1e-9) least = Math.min(least, Math.abs(p[0] * q[1] - q[0] * p[1]) / len);
  });
  return Number.isFinite(least) && least > 1e-6 ? least : 1;
}

const poly = (ax: number[], ay: number[], dx: number, dy: number) => {
  let d = '';
  for (let q = 0; q < ax.length; q++) d += `${q ? 'L' : 'M'}${pt(ax[q] + dx, ay[q] + dy)}`;
  return d + 'z';
};

/** The same for any outline: one band per edge, each running the outline's way round. */
function sweep(ox: number[], oy: number[], vx: number, vy: number): string {
  const n = ox.length;
  let area = 0;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; area += ox[i] * oy[j] - ox[j] * oy[i]; }
  let d = '';
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const cross = (ox[j] - ox[i]) * vy - (oy[j] - oy[i]) * vx;
    if (Math.abs(cross) < 1e-6) continue;
    const [p, q] = cross > 0 === area > 0 ? [i, j] : [j, i];
    d += `M${pt(ox[p], oy[p])}L${pt(ox[q], oy[q])} ${pt(ox[q] + vx, oy[q] + vy)} ${pt(ox[p] + vx, oy[p] + vy)}z`;
  }
  return d;
}

/** `arcs`: a plain dot is written as two arcs (shorter); without it every shape runs the same way round. */
function emitter(shape: ShapeType, t: ShapeXform, gridAngle: number, arcs = true): Emit {
  const [tx, ty] = shear(t);
  if (arcs && shape === 'circle' && t.sx === 1 && t.sy === 1 && tx === 0 && ty === 0 && t.elongate === 0) {
    return (x, y, r) => {
      const rr = r2(r);
      const d = r2(2 * r);
      return `M${r2(x - r)},${r2(y)}a${rr},${rr} 0 1,0 ${d},0a${rr},${rr} 0 1,0 ${-d},0z`;
    };
  }
  const cmds = shapeCmds(shape, t, gridAngle);
  return (x, y, size) => {
    let d = '';
    for (const cmd of cmds) {
      d += cmd.c;
      for (let i = 0; i < cmd.p.length; i += 2) d += `${i ? ' ' : ''}${r2(x + cmd.p[i] * size)},${r2(y + cmd.p[i + 1] * size)}`;
    }
    return d + 'z';
  };
}

/** Coverage of each paint at a point: [colour 1, colour 2, logo]. */
function coverFn(s: State, field: Field | null): { at(x: number, y: number, out: Float32Array): void; logo(x: number, y: number): number } {
  const { w, h } = s.canvas;
  const g = s.gradient;
  const lutG = makeLut(g.curve);
  const lutL = makeLut(s.logo.curve);
  const three = g.colors === '3';
  const a = (g.angle * Math.PI) / 180;
  const dx = Math.cos(a);
  const dy = Math.sin(a);
  const span = Math.abs(w * dx) + Math.abs(h * dy) || 1;
  const radius = Math.hypot(w, h) / 2;
  const { inset, spread } = s.logo;
  const reach = Math.max(1e-3, spread + inset);
  const same = s.logo.blend === 'same';
  const clear = s.logo.blend === 'clear';

  const logo = (x: number, y: number): number => {
    if (!field) return 0;
    const d = field.sample(x, y);
    if (d >= spread) return 0;
    return sampleLut(lutL, (d + inset) / reach);
  };
  const at = (x: number, y: number, out: Float32Array) => {
    let cov = 0;
    if (g.type === 'linear') cov = sampleLut(lutG, ((x - w / 2) * dx + (y - h / 2) * dy) / span + 0.5);
    else if (g.type === 'radial') cov = sampleLut(lutG, Math.hypot(x - w / 2, y - h / 2) / radius);
    let b = cov;
    let c = 0;
    if (three) { b = Math.min(1, cov * 2); c = Math.max(0, cov * 2 - 1); }
    let m = 0;
    if (field && same) {
      // Same grid: the paint with more coverage takes the point; a full layer underneath stays.
      const lc = logo(x, y);
      const top = c > EPS ? c : b;
      if (lc > EPS && lc >= top) { m = lc; if (c > EPS) c = 0; else b = 0; }
    }
    if (field && clear) {
      // Clear space: the raster thins out towards the logo and stops at it; the logo has no raster of its own.
      const keep = 1 - logo(x, y);
      b *= keep; c *= keep;
    }
    out[0] = b; out[1] = c; out[2] = m;
  };
  return { at, logo };
}

/** Lattice rows and columns that can touch the canvas (with a margin), in the lattice's own frame. */
function bounds(l: Lattice, w: number, h: number, stepU: number, grow = 1) {
  const cos = Math.cos(l.angle);
  const sin = Math.sin(l.angle);
  const m = l.px * 1.5 * grow;
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const [x, y] of [[-m, -m], [w + m, -m], [w + m, h + m], [-m, h + m]]) {
    const v = (-x * sin + y * cos) / l.d;
    const u = (x * cos + y * sin - l.b * v) / l.a;
    u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
  }
  return {
    cos, sin, m,
    i0: Math.floor(u0 / stepU) - 1, i1: Math.ceil(u1 / stepU) + 1,
    j0: Math.floor(v0 / l.ry) - 1, j1: Math.ceil(v1 / l.ry) + 1,
  };
}

const mod = (n: number, m: number) => ((n % m) + m) % m;

/**
 * Smooth value noise in -1..1 on a unit grid, two independent channels. With a `period` (whole
 * cells in x and y) it repeats, so a seamless tile stays seamless.
 */
function makeNoise(seed: number, period: [number, number] | null): (x: number, y: number, ch: number) => number {
  const hash = (ix: number, iy: number, ch: number) => {
    if (period) { ix = mod(ix, period[0]); iy = mod(iy, period[1]); }
    let n = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed * 2 + ch + 1, 2246822519);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 2147483647.5 - 1;
  };
  return (x, y, ch) => {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const top = hash(x0, y0, ch) + (hash(x0 + 1, y0, ch) - hash(x0, y0, ch)) * sx;
    const bottom = hash(x0, y0 + 1, ch) + (hash(x0 + 1, y0 + 1, ch) - hash(x0, y0 + 1, ch)) * sx;
    return top + (bottom - top) * sy;
  };
}

/** One period of a wave over t = 0..1, in -1..1. */
const WAVES: Record<State['line']['wave'], (t: number) => number> = {
  sine: (t) => Math.sin(2 * Math.PI * t),
  zigzag: (t) => 1 - 4 * Math.abs(mod(t + 0.25, 1) - 0.5),
};

/**
 * Reeded glass: bands across the canvas, each sliding what is under it along the band, more towards
 * its edges, so the artwork breaks at every band edge. `kx`, `ky` give the band coordinate (whole
 * numbers on the edges); in a seamless tile the bands are snapped to repeat with it.
 */
interface Glass { kx: number; ky: number; ax: number; ay: number; width: number; shift(t: number): number }

function glassFor(s: State): Glass | null {
  const g = s.glass;
  if (!(g.amount > 0)) return null;
  const a = (g.angle * Math.PI) / 180;
  let kx = -Math.sin(a) / g.width;
  let ky = Math.cos(a) / g.width;
  if (s.canvas.seamless) {
    const { w, h } = s.canvas;
    let ix = Math.round(kx * w);
    let iy = Math.round(ky * h);
    if (!ix && !iy) { if (Math.abs(kx) >= Math.abs(ky)) ix = Math.sign(kx) || 1; else iy = Math.sign(ky) || 1; }
    kx = ix / w;
    ky = iy / h;
  }
  const len = Math.hypot(kx, ky);
  const round = g.profile === 'round';
  return {
    kx, ky, ax: ky / len, ay: -kx / len, width: 1 / len,
    shift: (t) => g.amount * (round ? Math.sin((t * Math.PI) / 2) : t),
  };
}

const IDS = ['halftone-1', 'halftone-2', 'logo-halo'];

/** The layers for a state, bottom first. `field` is the logo's distance field (null: no logo). */
export function buildLayers(s: State, field: Field | null): { layers: Layer[]; dots: number } {
  const l = latticeFor(s);
  const { w, h } = s.canvas;
  const shape = s.grid.shape;
  const cover = coverFn(s, field);
  const parts: string[][] = [[], [], []];
  const out = new Float32Array(3);
  let dots = 0;
  const offset = !!field && s.logo.blend === 'offset';
  const glass = glassFor(s);
  // The hard shadow: every shape again, moved, and (joined) the band between the two.
  const cast = s.shadow.on && (s.shadow.x !== 0 || s.shadow.y !== 0 || s.shadow.spread > 0) ? s.shadow : null;
  const spread = cast ? cast.spread || 0 : 0;
  const vx = cast ? cast.x : 0;
  const vy = cast ? cast.y : 0;
  const far = Math.hypot(vx, vy) + Math.max(0, spread);
  const shade: string[] = [];

  if (shape === 'line') {
    // Line effects: a wave along each row and a noise warp of the whole field. In a seamless tile the
    // wave and the noise are snapped so they repeat with it.
    const ln = s.line;
    const seamless = s.canvas.seamless;
    const cosA = Math.cos(l.angle);
    const sinA = Math.sin(l.angle);
    // The wave's phase grows by `freq` per mm along a row and by `lean` per mm across the rows.
    let freq = 1 / ln.length;
    let lean = ln.shift / l.py;
    if (seamless) {
      let kx = Math.round((freq * cosA - lean * sinA) * w);
      let ky = Math.round((freq * sinA + lean * cosA) * h);
      if (!kx && !ky) { if (Math.abs(cosA) >= Math.abs(sinA)) kx = 1; else ky = 1; }
      freq = (kx / w) * cosA + (ky / h) * sinA;
      lean = (-kx / w) * sinA + (ky / h) * cosA;
    }
    const wave = ln.amp > 0 ? WAVES[ln.wave] : null;
    const cells: [number, number] = [Math.max(1, Math.round(w / ln.warpScale)), Math.max(1, Math.round(h / ln.warpScale))];
    const noise = ln.warp > 0 ? makeNoise(ln.seed, seamless ? cells : null) : null;
    const nx = seamless ? cells[0] / w : 1 / ln.warpScale;
    const ny = seamless ? cells[1] / h : 1 / ln.warpScale;
    const step = Math.max(Math.max(w, h) / 6000, Math.min(
      l.px / 2,
      wave && freq ? 1 / (24 * Math.abs(freq)) : Infinity,
      noise ? ln.warpScale / 8 : Infinity,
      glass ? glass.width / 12 : Infinity,
    ));
    const b = bounds(l, w, h, step, 1 + (ln.amp + ln.warp + s.glass.amount + far) / (l.px * 1.5));
    const ox: number[] = [];
    const oy: number[] = [];
    const gx: number[] = [];
    const gy: number[] = [];
    const n = b.i1 - b.i0 + 1;
    const xs: number[] = [];
    const ys: number[] = [];
    const th: number[][] = [[], [], []];
    /** 1: a ribbon may not run into this sample from the one before (a glass band edge). */
    const cut: number[] = [];
    const row = (j: number, logoOnly: boolean) => {
      xs.length = ys.length = cut.length = th[0].length = th[1].length = th[2].length = 0;
      const put = (x: number, y: number, brk: number) => {
        if (logoOnly) { out[0] = out[1] = 0; out[2] = cover.logo(x, y); } else cover.at(x, y, out);
        xs.push(x); ys.push(y); cut.push(brk);
        for (let k = 0; k < 3; k++) th[k].push(out[k] > EPS ? (out[k] * l.py) / 2 : 0);
      };
      let px0 = 0, py0 = 0, c0 = 0;
      for (let i = 0; i < n; i++) {
        const u = (b.i0 + i) * step;
        const v = j * l.py + (wave ? ln.amp * wave(u * freq + j * l.py * lean) : 0);
        let x = u * b.cos - v * b.sin;
        let y = u * b.sin + v * b.cos;
        if (noise) {
          const dx = noise(x * nx, y * ny, 0);
          y += ln.warp * noise(x * nx, y * ny, 1);
          x += ln.warp * dx;
        }
        let brk = 0;
        if (glass) {
          const c = x * glass.kx + y * glass.ky;
          const band = Math.floor(c);
          const before = Math.floor(c0);
          if (i && band !== before) {
            brk = 1;
            if (Math.abs(band - before) === 1) {
              // End the ribbon exactly on the band edge and start the next one there.
              const f = (Math.max(band, before) - c0) / (c - c0);
              const ex = px0 + f * (x - px0);
              const ey = py0 + f * (y - py0);
              const side = band > before ? 1 : -1;
              put(ex + glass.ax * glass.shift(side), ey + glass.ay * glass.shift(side), 0);
              put(ex + glass.ax * glass.shift(-side), ey + glass.ay * glass.shift(-side), 1);
              brk = 0;
            }
          }
          px0 = x; py0 = y; c0 = c;
          const sh = glass.shift(2 * (c - band) - 1);
          x += glass.ax * sh;
          y += glass.ay * sh;
        }
        put(x, y, brk);
      }
      // Each run of inked samples becomes one ribbon: along the top edge, back along the bottom.
      const count = xs.length;
      for (let k = 0; k < 3; k++) {
        const t = th[k];
        let i = 0;
        while (i < count) {
          if (t[i] === 0) { i++; continue; }
          const from = i > 0 && !cut[i] ? i - 1 : i;
          i++;
          while (i < count && t[i] > 0 && !cut[i]) i++;
          const to = i < count && !cut[i] ? i : i - 1;
          if (to === from) continue;
          ox.length = oy.length = 0;
          for (let q = from; q <= to; q++) { ox.push(xs[q] + t[q] * b.sin); oy.push(ys[q] - t[q] * b.cos); }
          for (let q = to; q >= from; q--) { ox.push(xs[q] - t[q] * b.sin); oy.push(ys[q] + t[q] * b.cos); }
          parts[k].push(poly(ox, oy, 0, 0));
          if (cast && !spread) shade.push(poly(ox, oy, vx, vy) + (cast.join ? sweep(ox, oy, vx, vy) : ''));
          else if (cast) {
            // The shadow's own ribbon: thicker (or thinner) by the spread on each side.
            gx.length = gy.length = 0;
            const g = (q: number) => (t[q] > 0 ? Math.max(0, t[q] + spread) : 0);
            for (let q = from; q <= to; q++) { gx.push(xs[q] + g(q) * b.sin); gy.push(ys[q] - g(q) * b.cos); }
            for (let q = to; q >= from; q--) { gx.push(xs[q] - g(q) * b.sin); gy.push(ys[q] + g(q) * b.cos); }
            shade.push(poly(gx, gy, vx, vy) + (cast.join ? poly(gx, gy, 0, 0) + sweep(gx, gy, vx, vy) : ''));
          }
          dots++;
        }
      }
    };
    for (let j = b.j0; j <= b.j1; j++) row(j, false);
    if (offset) for (let j = b.j0; j <= b.j1; j++) row(j + 0.5, true);
  } else {
    const emit = emitter(shape, s.xform, l.angle - l.turn);
    const drawn = shapeCmds(shape, s.xform, l.angle - l.turn);
    const join = cast?.join ? joiner(drawn, vx, vy) : null;
    // The shadow's shapes all run one way round, so a shape, its copy and the band between fill as one.
    const solid = emitter(shape, s.xform, l.angle - l.turn, false);
    const grown = spread / inradius(drawn);
    // Stretched shapes reach further past the frame.
    const t = s.xform;
    const tall = t.sy * (1 + t.elongate);
    const [tx, ty] = shear(t);
    const reach = Math.max(1, t.sx + Math.abs(tx) * tall, tall + Math.abs(ty) * t.sx);
    const b = bounds(l, w, h, l.px, reach + (s.glass.amount + far) / (l.px * 1.5));
    const edge = l.px * 1.5 * reach + far;
    const pass = (du: number, dv: number, logoOnly: boolean) => {
      for (let j = b.j0; j <= b.j1; j++) {
        const v = j * l.ry + dv;
        const shift = l.stagger && j & 1 ? l.px / 2 : 0;
        for (let i = b.i0; i <= b.i1; i++) {
          const u = i * l.px + shift + du;
          const lx = l.a * u + l.b * v;
          const ly = l.d * v;
          let x = lx * b.cos - ly * b.sin;
          let y = lx * b.sin + ly * b.cos;
          if (glass) {
            const c = x * glass.kx + y * glass.ky;
            const sh = glass.shift(2 * (c - Math.floor(c)) - 1);
            x += glass.ax * sh;
            y += glass.ay * sh;
          }
          if (x < -edge || x > w + edge || y < -edge || y > h + edge) continue;
          if (logoOnly) { out[0] = out[1] = 0; out[2] = cover.logo(x, y); } else cover.at(x, y, out);
          for (let k = 0; k < 3; k++) {
            if (out[k] <= EPS) continue;
            // Full coverage bleeds a little, so shapes that meet edge to edge leave no hairline.
            const size = shapeSize(shape, l, out[k]) * (out[k] >= 0.999 ? 1.02 : 1);
            parts[k].push(emit(x, y, size));
            const big = size + grown;
            if (cast && big > 0) shade.push(solid(x + vx, y + vy, big) + (join ? (spread ? solid(x, y, big) : '') + join(x, y, big) : ''));
            dots++;
          }
        }
      }
    };
    pass(0, 0, false);
    // The second grid sits in the gaps of the first.
    if (offset) pass(l.px / 2, l.stagger ? 0 : l.ry / 2, true);
  }

  // Shadow only: the shapes are painted in the background colour, so they read as cut out of the shadow.
  const bg = s.gradient.background;
  const colors = cast?.only ? [bg, bg, bg] : [s.gradient.color1, s.gradient.color2, s.logo.color];
  const layers: Layer[] = [];
  if (cast && shade.length) layers.push({ id: 'shadow', color: cast.color, d: shade.join('') });
  for (let k = 0; k < 3; k++) if (parts[k].length) layers.push({ id: IDS[k], color: colors[k], d: parts[k].join('') });
  return { layers, dots };
}
