/** The pattern generator's state, its defaults and its place in localStorage. Lengths are in the tile's unit. */

export type LayoutMode = 'grid' | 'scatter';
export type GridType = 'square' | 'brick' | 'diamond' | 'hex';
export type ColorMode = 'original' | 'single' | 'palette';
export type Unit = 'px' | 'mm';
/** How many pixels a millimetre becomes, when switching units and in a PNG of a millimetre tile (about 203 dpi). */
export const PX_PER_MM = 8;

export interface State {
  /** One repeat of the pattern. `repeat` is how many times the preview shows it across and down. */
  tile: { unit: Unit; w: number; h: number; background: string; repeat: number };
  motif: {
    /** The dropped SVG; null shows the demo mark. */
    svg: string | null;
    /** Longer side, before the random size. */
    size: number;
    rotation: number;
    colors: ColorMode;
    color: string; color2: string; color3: string;
  };
  layout: {
    mode: LayoutMode;
    grid: GridType;
    /** Distance between neighbours; rounded so whole rows and columns fill the tile. */
    spacing: number;
    /** Scatter: how many motifs the tile holds. */
    count: number;
    /** Grid: the tile takes its size from `cols` × `rows` cells at the exact spacing, instead of the grid bending to the tile. */
    fit: boolean;
    cols: number; rows: number;
  };
  random: {
    seed: number;
    /** Degrees either way from the motif's rotation. */
    rotation: number;
    /** Random turns land on multiples of this many degrees; 0 leaves them free. */
    step: number;
    /** Size range, as multiples of the motif's size. */
    sizeMin: number; sizeMax: number;
    /** Grid: how far a motif may leave its point, as a share of the spacing. */
    jitter: number;
    /** Half of the motifs are mirrored. */
    mirror: boolean;
    /** Share of the motifs left out. */
    drop: number;
  };
}

export const defaults = (): State => ({
  tile: { unit: 'px', w: 1600, h: 1600, background: '#ffffff', repeat: 2 },
  motif: { svg: null, size: 240, rotation: 0, colors: 'single', color: '#111111', color2: '#9a9a9a', color3: '#d0432b' },
  layout: { mode: 'grid', grid: 'hex', spacing: 400, count: 14, fit: false, cols: 6, rows: 6 },
  random: { seed: 1, rotation: 0, step: 0, sizeMin: 1, sizeMax: 1, jitter: 0, mirror: false, drop: 0 },
});

/**
 * What a first visit (and "Reset everything") shows: a pattern with some life in it. `defaults` stays
 * plain: it is where each setting's own reset button and "Reset randomness" lead.
 */
export function starter(): State {
  const d = defaults();
  Object.assign(d.tile, { background: '#0a0a0a', repeat: 2 });
  Object.assign(d.motif, { size: 200, colors: 'palette', color: '#f0f0f0', color2: '#8c8c8c', color3: '#4a4a4a' });
  Object.assign(d.layout, { grid: 'hex', spacing: 260, fit: true, cols: 6, rows: 6 });
  Object.assign(d.random, { seed: 24, rotation: 180, step: 45, sizeMin: 0.55, sizeMax: 1.15 });
  return d;
}

/** Switches the unit and converts every length (8 px per mm), so the pattern stays as it is. */
export function setUnit(s: State, unit: Unit): void {
  if (s.tile.unit === unit) return;
  const f = unit === 'px' ? (v: number) => Math.round(v * PX_PER_MM) : (v: number) => Math.round((v / PX_PER_MM) * 2) / 2;
  s.tile.unit = unit;
  s.tile.w = f(s.tile.w);
  s.tile.h = f(s.tile.h);
  s.motif.size = f(s.motif.size);
  s.layout.spacing = f(s.layout.spacing);
}

/** The defaults with their lengths in the given unit. */
export function defaultsIn(unit: Unit): State {
  const d = defaults();
  setUnit(d, unit);
  return d;
}

const KEY = 'klab-patterns-v1';

/** Saved values over the defaults, group by group, so a state from an older build still loads. */
export function loadState(): State {
  const d = defaults();
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<State> | null;
    if (!saved || typeof saved !== 'object') return starter();
    // A state saved before the unit existed is in millimetres.
    if (saved.tile && typeof saved.tile === 'object' && !saved.tile.unit) d.tile.unit = 'mm';
    for (const k of Object.keys(d) as (keyof State)[]) {
      if (saved[k] && typeof saved[k] === 'object') Object.assign(d[k], saved[k]);
    }
  } catch { return starter(); }
  return d;
}

export function saveState(s: State): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // Most likely the motif is too large for the quota: keep everything else.
    try { localStorage.setItem(KEY, JSON.stringify({ ...s, motif: { ...s.motif, svg: null } })); } catch { /* storage is off */ }
  }
}
