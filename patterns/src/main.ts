/**
 * The pattern generator: one SVG motif repeated over a seamless tile, on a grid or scattered, with
 * random turn, size and position. The state lives in localStorage; nothing leaves the browser.
 */
import '../../shared/base.css';
import '../../shared/ui/ui.css';
import '../../shared/tool/tool.css';
import './style.css';
import { toast } from '../../shared/ui';
import { download } from '../../shared/tool/download';
import { DEMO_SVG, loadImage, logoDocument, logoMarkup, MAX_SVG_BYTES, parseLogo, type Logo } from '../../shared/tool/mark';
import { estimate, gridFor, MAX_MOTIFS, place } from './engine';
import { deviceArea, paint, pngScale, toPng, toSvg, type Artwork } from './exporter';
import { createPanel } from './panel';
import { loadState, PX_PER_MM, saveState, starter, type State } from './state';

/** Below this many motifs in a tile the status line warns that the repeat will show. */
const FEW_MOTIFS = 16;
/** Longer side of the motif's preview raster. */
const RASTER_PX = 1024;

const state: State = loadState();
const stage = document.querySelector<HTMLElement>('[data-stage]')!;
const canvas = document.createElement('canvas');
canvas.className = 'tool-canvas';
stage.append(canvas);
const ctx = canvas.getContext('2d')!;

/** The motif twice: in one ink (recoloured at will) and in its own colours. */
let ink: Logo | null = null;
let own: Logo | null = null;
let version = 0;
let imgs: (CanvasImageSource | null)[] = [];
let imgKey = '';
let art: Artwork | null = null;

const panel = createPanel(state, {
  change: () => schedule(),
  motifFile: (file) => { void readFile(file); },
  clearMotif: () => { state.motif.svg = null; setMotif(null); panel.refresh(); schedule(); },
  exportSvg: () => { if (art) download(new Blob([toSvg(state, art)], { type: 'image/svg+xml' }), 'pattern.svg'); },
  exportPng: () => { void exportPng(); },
  reset: () => {
    const d = starter();
    for (const k of Object.keys(d) as (keyof State)[]) Object.assign(state[k], d[k]);
    setMotif(null);
    panel.refresh();
    schedule();
  },
});
document.querySelector('[data-panel]')!.replaceWith(panel.el);

function setMotif(text: string | null): void {
  const source = text ?? DEMO_SVG;
  const one = parseLogo(source);
  own = parseLogo(source, true);
  ink = one;
  version++;
}

/** The motif is drawn afresh at the size the PNG needs, so large motifs stay sharp. */
async function exportPng(): Promise<void> {
  if (!art || !ink) return;
  const now = art;
  const vb = ink.vb;
  const asked = state.tile.unit === 'mm' ? PX_PER_MM : 1;
  const k = pngScale(state, asked, deviceArea());
  const largest = Math.max(0, ...now.items.map((m) => m.scale)) * state.motif.size * k;
  const px = Math.min(4096, Math.max(64, Math.ceil(largest)));
  try {
    const imgs = await Promise.all(now.markup.map((inner) => loadImage(logoDocument({ inner, vb }, '#000000', px))));
    download(await toPng(state, { ...now, imgs }, k), 'pattern.png');
    if (k < asked) toast(`The tile is too large for a PNG at full size: saved at ${Math.round(state.tile.w * k)} × ${Math.round(state.tile.h * k)} px. The SVG keeps the full size.`);
  } catch (e) {
    toast(e instanceof Error ? e.message : 'The PNG could not be made.', 'error');
  }
}

async function readFile(file: File): Promise<void> {
  try {
    if (file.size > MAX_SVG_BYTES) throw new Error('The SVG is over 2 MB.');
    const text = await file.text();
    setMotif(text);
    state.motif.svg = text;
    panel.setMotifError(undefined);
    panel.refresh();
    schedule();
  } catch (e) {
    panel.setMotifError(e instanceof Error ? e.message : 'This file could not be read.');
  }
}

/** The motif's markup per palette index, for the colours in use. */
function markups(): string[] {
  if (!ink || !own) return [];
  const m = state.motif;
  if (m.colors === 'original') return [own.inner];
  return (m.colors === 'palette' ? [m.color, m.color2, m.color3] : [m.color]).map((c) => logoMarkup(ink!, c));
}

/** The rasters follow the motif and its colours; they arrive a moment after either changes. */
function ensureRasters(markup: string[]): void {
  if (!ink) return;
  const key = `${version}|${markup.length}|${state.motif.colors}|${state.motif.color}|${state.motif.color2}|${state.motif.color3}`;
  if (key === imgKey) return;
  imgKey = key;
  const mark = ink;
  Promise.all(markup.map((inner) => loadImage(logoDocument({ inner, vb: mark.vb }, '#000000', RASTER_PX)))).then(
    (loaded) => { if (key === imgKey) { imgs = loaded; schedule(); } },
    () => { if (key === imgKey) toast('This SVG could not be drawn.', 'error'); },
  );
}

let queued = false;
let saveTimer: ReturnType<typeof setTimeout> | undefined;
function schedule(): void {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => saveState(state), 300);
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; render(); });
}

function render(): void {
  if (!ink) return;
  const asked = estimate(state);
  if (asked > MAX_MOTIFS) {
    panel.setStatus(`${asked.toLocaleString('en')} motifs is too many to draw. Raise Spacing or shrink the tile.`);
    return;
  }
  const markup = markups();
  ensureRasters(markup);
  art = { items: place(state), vb: ink.vb, markup, imgs: imgs.length === markup.length ? imgs : [] };

  const { w, h } = state.tile;
  const n = Math.max(1, Math.round(state.tile.repeat));
  const room = stage.getBoundingClientRect();
  const view = Math.max(0.01, Math.min((room.width - 48) / (w * n), (room.height - 48) / (h * n)));
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  // Each tile covers whole device pixels: a tile edge between two pixels shows as a faint line.
  const tw = Math.max(1, Math.round(w * view * dpr));
  const th = Math.max(1, Math.round(h * view * dpr));
  canvas.style.width = `${(tw * n) / dpr}px`;
  canvas.style.height = `${(th * n) / dpr}px`;
  canvas.width = tw * n;
  canvas.height = th * n;
  for (let ty = 0; ty < n; ty++) {
    for (let tx = 0; tx < n; tx++) {
      ctx.setTransform(tw / w, 0, 0, th / h, tx * tw, ty * th);
      paint(ctx, state, art);
    }
  }
  const r = (v: number) => (Math.round(v * 100) / 100).toString();
  const g = gridFor(state);
  const pitch = state.layout.mode === 'grid' ? ` · ${g.cols} × ${g.rows} grid, pitch ${r(g.px)} × ${r(g.py)} ${state.tile.unit}` : '';
  // With a handful of motifs the eye finds the repeat at once.
  const few = art.items.length < FEW_MOTIFS ? ' · Few motifs, so the repeat shows: enlarge the tile or lower the spacing.' : '';
  panel.setStatus(`${art.items.length.toLocaleString('en')} motifs · tile ${w} × ${h} ${state.tile.unit}${pitch}${few}`);
}

new ResizeObserver(() => schedule()).observe(stage);

try {
  setMotif(state.motif.svg);
} catch {
  state.motif.svg = null;
  setMotif(null);
}
panel.refresh();
schedule();
