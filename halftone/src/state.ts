/** The editor's state, its defaults and its place in localStorage. */
import { presetCurve, type Curve } from './curve';

export type GridType = 'square' | 'diag' | 'hex';
export type ShapeType = 'circle' | 'square' | 'diamond' | 'hexagon' | 'line';

/** How each shape is drawn on its grid point: stretch, skew and turn, and how far its halves are pulled apart. */
export interface ShapeXform {
  sx: number; sy: number;
  /** Degrees: `skew` leans the shape sideways (along x), `skewY` along y. */
  skew: number; skewY: number;
  rot: number; elongate: number;
  /** The grid is stretched, skewed and opened up with the shape, so shapes still tile and the tone holds. */
  follow: boolean;
}

/** Effects on the Line shape. Lengths in millimetres. */
export interface LineFx {
  wave: 'sine' | 'zigzag';
  amp: number;
  length: number;
  /** How far each row's wave is moved along, as a share of the wavelength. */
  shift: number;
  /** Noise warp: how far points are pushed, and the size of its features. */
  warp: number;
  warpScale: number;
  seed: number;
}

/** Reeded glass over the raster: bands that slide what is under them along the band. */
export interface GlassFx {
  /** How far the artwork slides at a band's edge, in millimetres; 0 switches the glass off. */
  amount: number;
  /** Band width in millimetres. */
  width: number;
  /** Degrees; 90 gives upright bands. */
  angle: number;
  /** Flat: straight facets. Round: the slide eases off towards the band's edges. */
  profile: 'flat' | 'round';
}

/** A hard shadow: every shape again in one flat colour, moved by `x`, `y` millimetres, with no blur. */
export interface ShadowFx {
  on: boolean;
  x: number;
  y: number;
  color: string;
  /** Millimetres the shadow is grown past the shape's edge on every side (negative: shrunk). */
  spread: number;
  /** The shapes themselves take the background colour: only the shadow shows, with the shape cut out of it. */
  only: boolean;
  /** Fills the gap between each shape and its shadow, so the shadow reads as cast by a solid block. */
  join: boolean;
}

/** Every length is in millimetres: one canvas unit is 1 mm. */
export interface State {
  /** `unit` names what one canvas unit is: a millimetre (SVG in mm, PNG at 8 px per mm) or a pixel (both 1:1). */
  canvas: { w: number; h: number; unit: 'mm' | 'px'; seamless: boolean; tiles: boolean };
  grid: { type: GridType; shape: ShapeType; cell: number; angle: number };
  xform: ShapeXform;
  line: LineFx;
  glass: GlassFx;
  shadow: ShadowFx;
  gradient: {
    type: 'none' | 'linear' | 'radial';
    /** Degrees; 90 runs top to bottom. */
    angle: number;
    colors: '2' | '3';
    background: string;
    color1: string;
    color2: string;
    curve: Curve;
  };
  logo: {
    show: boolean;
    color: string;
    /** Centre, as fractions of the canvas. */
    x: number;
    y: number;
    /** Width as a fraction of the canvas width. */
    size: number;
    rotation: number;
    /** Millimetres. */
    inset: number;
    spread: number;
    curve: Curve;
    /** `clear`: the raster fades out around the logo instead of drawing it; the vector core shows the logo. */
    blend: 'same' | 'offset' | 'clear';
    core: boolean;
    /** The dropped file's text; null shows the demo mark. */
    svg: string | null;
  };
}

export const defaultXform = (): ShapeXform => ({ sx: 1, sy: 1, skew: 0, skewY: 0, rot: 0, elongate: 0, follow: true });
export const defaultLine = (): LineFx => ({ wave: 'sine', amp: 0, length: 40, shift: 0, warp: 0, warpScale: 60, seed: 1 });

export const defaultGlass = (): GlassFx => ({ amount: 0, width: 20, angle: 90, profile: 'flat' });

export const defaultShadow = (): ShadowFx => ({ on: false, x: 2, y: 2, color: '#9a9a9a', spread: 0, only: false, join: true });

export const defaults = (): State => ({
  canvas: { w: 300, h: 400, unit: 'mm', seamless: false, tiles: false },
  grid: { type: 'diag', shape: 'circle', cell: 6, angle: 0 },
  xform: defaultXform(),
  line: defaultLine(),
  glass: defaultGlass(),
  shadow: defaultShadow(),
  gradient: {
    type: 'linear', angle: 90, colors: '2',
    background: '#ffffff', color1: '#000000', color2: '#ffde00',
    curve: presetCurve('short'),
  },
  logo: {
    show: true, color: '#000000', x: 0.5, y: 0.68, size: 0.6, rotation: 0,
    inset: 0, spread: 35, curve: presetCurve('tail'), blend: 'same', core: true, svg: null,
  },
});

const KEY = 'klab-halftone-v2';
/** The first build's state, in abstract units: four of them become one millimetre. */
const KEY_V1 = 'klab-halftone-v1';
const V1_UNITS_PER_MM = 4;

function readV1(): Partial<State> | null {
  const old = JSON.parse(localStorage.getItem(KEY_V1) ?? 'null') as Partial<State> | null;
  if (!old || typeof old !== 'object') return null;
  const mm = (v: unknown) => (typeof v === 'number' ? Math.round((v / V1_UNITS_PER_MM) * 100) / 100 : undefined);
  if (old.canvas) Object.assign(old.canvas, { w: mm(old.canvas.w), h: mm(old.canvas.h) });
  if (old.grid) Object.assign(old.grid, { cell: mm(old.grid.cell) });
  if (old.logo) Object.assign(old.logo, { spread: mm(old.logo.spread), inset: mm(old.logo.inset) });
  return JSON.parse(JSON.stringify(old)) as Partial<State>;
}

/**
 * Saved values over the defaults, so a state from an older build still loads. A value is taken only
 * when it has the default's type; anything else in `saved` is left out.
 */
export function mergeState(saved: unknown): State {
  const d = defaults();
  if (!saved || typeof saved !== 'object') return d;
  for (const k of Object.keys(d) as (keyof State)[]) {
    const from = (saved as Record<string, unknown>)[k];
    if (!from || typeof from !== 'object') continue;
    const to = d[k] as unknown as Record<string, unknown>;
    for (const key of Object.keys(to)) {
      const v = (from as Record<string, unknown>)[key];
      // The logo's file is text or null; every other value keeps its type.
      const fits = to[key] === null ? v === null || typeof v === 'string' : v !== null && typeof v === typeof to[key];
      if (fits) to[key] = v;
    }
  }
  return d;
}

export function loadState(): State {
  try {
    return mergeState((JSON.parse(localStorage.getItem(KEY) ?? 'null') as unknown) ?? readV1());
  } catch { /* unreadable: start fresh */ }
  return defaults();
}

export function saveState(s: State): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // Most likely the logo is too large for the quota: keep everything else.
    try { localStorage.setItem(KEY, JSON.stringify({ ...s, logo: { ...s.logo, svg: null } })); } catch { /* storage is off */ }
  }
}
