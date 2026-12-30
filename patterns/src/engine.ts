/**
 * Where the motifs go. A tile holds motifs on a grid or scattered; every position, turn and size
 * comes from the seed, and everything wraps around the tile's edges, so the tile repeats without a seam.
 */
import type { State } from './state';

/** One motif: its centre in the tile, turn in degrees, size multiplier, mirror, and palette index. */
export interface Instance { x: number; y: number; rot: number; scale: number; flip: boolean; color: number }

/** Above this the preview and the export get slow. */
export const MAX_MOTIFS = 4000;

/** A number in [0, 1) that depends only on the seed, the motif's index and the channel asked for. */
export function rnd(seed: number, i: number, ch: number): number {
  let h = (Math.imul(seed | 0, 0x9e3779b1) ^ Math.imul(i + 1, 0x85ebca6b) ^ Math.imul(ch + 1, 0xc2b2ae35)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const CH = { x: 0, y: 1, rot: 2, size: 3, flip: 4, color: 5, drop: 6 };

export interface Grid { cols: number; rows: number; px: number; py: number; stagger: boolean }

/** The column and row pitch the spacing asks for, before any rounding to the tile. */
function pitch(s: State): { px: number; ry: number; stagger: boolean } {
  const type = s.layout.grid;
  // Diamond: neighbours sit diagonally, so the row pitch is half the column pitch.
  const px = Math.max(0.5, s.layout.spacing) * (type === 'diamond' ? Math.SQRT2 : 1);
  return { px, ry: px * (type === 'diamond' ? 0.5 : type === 'hex' ? Math.sqrt(3) / 2 : 1), stagger: type !== 'square' };
}

/** Rows the fitted tile holds: shifted rows come in pairs. */
export const fitRows = (s: State): number => {
  const rows = Math.max(1, Math.round(s.layout.rows));
  return s.layout.grid === 'square' ? rows : 2 * Math.max(1, Math.round(rows / 2));
};

/**
 * With `layout.fit` on a grid, sizes the tile to hold `cols` × `rows` cells at the asked spacing, so the
 * grid keeps its true proportions (to a whole pixel, or 0.01 mm). Says whether the tile changed.
 */
export function fitTile(s: State): boolean {
  if (!s.layout.fit || s.layout.mode !== 'grid') return false;
  const { px, ry } = pitch(s);
  const q = s.tile.unit === 'px' ? 1 : 100;
  const w = Math.max(1 / q, Math.round(Math.max(1, Math.round(s.layout.cols)) * px * q) / q);
  const h = Math.max(1 / q, Math.round(fitRows(s) * ry * q) / q);
  const changed = w !== s.tile.w || h !== s.tile.h;
  s.tile.w = w;
  s.tile.h = h;
  return changed;
}

/** The most motifs Scatter can be asked for, and the most columns or rows of a fitted tile. */
export const MAX_COUNT = 2000;
export const MAX_CELLS = 40;

/**
 * Makes the sample `k` times larger each way at the same motif size and density: the tile grows (or its
 * columns and rows do) and Scatter gets `k²` times the motifs, so the repeat comes `k` times less often.
 * The preview shows about the same area as before.
 */
export function enlarge(s: State, k: number): void {
  const cells = (v: number) => Math.min(MAX_CELLS, Math.max(1, Math.round(v * k)));
  if (s.layout.mode === 'grid' && s.layout.fit) {
    s.layout.cols = cells(s.layout.cols);
    s.layout.rows = cells(s.layout.rows);
  } else {
    const q = s.tile.unit === 'px' ? 1 : 2;
    s.tile.w = Math.max(1, Math.round(s.tile.w * k * q) / q);
    s.tile.h = Math.max(1, Math.round(s.tile.h * k * q) / q);
    if (s.layout.mode === 'scatter') s.layout.count = Math.min(MAX_COUNT, Math.max(1, Math.round(s.layout.count * k * k)));
  }
  s.tile.repeat = Math.min(4, Math.max(1, Math.round(s.tile.repeat / k)));
}

/** The grid nearest the asked spacing that fills the tile with whole columns and rows. */
export function gridFor(s: State): Grid {
  const { w, h } = s.tile;
  const { px, ry, stagger } = pitch(s);
  const cols = Math.max(1, Math.round(w / px));
  // Shifted rows repeat every two rows.
  const rows = stagger ? 2 * Math.max(1, Math.round(h / ry / 2)) : Math.max(1, Math.round(h / ry));
  return { cols, rows, px: w / cols, py: h / rows, stagger };
}

const wrap = (v: number, m: number) => ((v % m) + m) % m;

/** Scatter: each new point is the candidate farthest from the points so far, measured around the tile's edges. */
function scatter(n: number, w: number, h: number, seed: number): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    let best: [number, number] = [0, 0];
    let bestD = -1;
    const tries = i === 0 ? 1 : 24;
    for (let k = 0; k < tries; k++) {
      const x = rnd(seed, i * 64 + k, CH.x) * w;
      const y = rnd(seed, i * 64 + k, CH.y) * h;
      let near = Infinity;
      for (const [qx, qy] of pts) {
        const dx = Math.abs(x - qx);
        const dy = Math.abs(y - qy);
        near = Math.min(near, Math.hypot(Math.min(dx, w - dx), Math.min(dy, h - dy)));
      }
      if (near > bestD) { bestD = near; best = [x, y]; }
    }
    pts.push(best);
  }
  return pts;
}

/** How many motifs the layout asks for, before any are dropped. */
export function estimate(s: State): number {
  if (s.layout.mode === 'scatter') return Math.max(1, Math.round(s.layout.count));
  const g = gridFor(s);
  return g.cols * g.rows;
}

/** Every motif in one tile, centres inside the tile. */
export function place(s: State): Instance[] {
  const { w, h } = s.tile;
  const r = s.random;
  let pts: [number, number][];
  if (s.layout.mode === 'scatter') {
    pts = scatter(Math.max(1, Math.round(s.layout.count)), w, h, r.seed);
  } else {
    const g = gridFor(s);
    const reach = (r.jitter * s.layout.spacing) / 2;
    pts = [];
    for (let j = 0; j < g.rows; j++) {
      for (let i = 0; i < g.cols; i++) {
        const n = j * g.cols + i;
        const x = (i + 0.5 + (g.stagger && j % 2 ? 0.5 : 0)) * g.px + (rnd(r.seed, n, CH.x) * 2 - 1) * reach;
        const y = (j + 0.5) * g.py + (rnd(r.seed, n, CH.y) * 2 - 1) * reach;
        pts.push([wrap(x, w), wrap(y, h)]);
      }
    }
  }
  const lo = Math.min(r.sizeMin, r.sizeMax);
  const hi = Math.max(r.sizeMin, r.sizeMax);
  const colors = s.motif.colors === 'palette' ? 3 : 1;
  const out: Instance[] = [];
  pts.forEach(([x, y], n) => {
    if (rnd(r.seed, n, CH.drop) < r.drop) return;
    let turn = (rnd(r.seed, n, CH.rot) * 2 - 1) * r.rotation;
    if (r.step > 0) turn = Math.round(turn / r.step) * r.step;
    out.push({
      x, y,
      rot: s.motif.rotation + turn,
      scale: lo + (hi - lo) * rnd(r.seed, n, CH.size),
      flip: r.mirror && rnd(r.seed, n, CH.flip) < 0.5,
      color: Math.min(colors - 1, Math.floor(rnd(r.seed, n, CH.color) * colors)),
    });
  });
  return out;
}

/**
 * The moves (in tiles) at which a motif of radius `r` centred at x, y shows inside the tile: [0, 0]
 * and one more for every edge it crosses, so what leaves on one side comes back on the other.
 */
export function copies(x: number, y: number, r: number, w: number, h: number): [number, number][] {
  const span = (p: number, size: number) => {
    const out: number[] = [];
    for (let k = Math.ceil((-r - p) / size); p + k * size - r < size; k++) if (p + k * size + r > 0) out.push(k * size + 0);
    return out;
  };
  const out: [number, number][] = [];
  for (const dy of span(y, h)) for (const dx of span(x, w)) out.push([dx, dy]);
  return out;
}

/** A motif's drawn width and height (longer side 1) from its viewBox. */
export const unitSize = (vb: { w: number; h: number }) => {
  const m = Math.max(vb.w, vb.h);
  return { w: vb.w / m, h: vb.h / m };
};
