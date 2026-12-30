/**
 * The halftone generator: a gradient drawn as vector shapes on a grid, with a logo blended into the
 * same grid. The state lives in localStorage; nothing leaves the browser.
 */
import '../../shared/base.css';
import '../../shared/ui/ui.css';
import '../../shared/tool/tool.css';
import './style.css';
import { toast } from '../../shared/ui';
import { buildLayers, estimateDots, latticeFor, MAX_DOTS, type Field } from './engine';
import { download, paint, toPng, toSvg, type Artwork } from './exporter';
import { buildField, DEMO_SVG, loadImage, logoDocument, MAX_SVG_BYTES, parseLogo, placement, type Logo } from './logo';
import { createPanel } from './panel';
import { pngWithSettings, settingsFromFile } from './settings';
import { defaults, loadState, saveState, type State } from './state';

/** 8 px per mm is about 203 dpi. */
const PNG_PX_PER_MM = 8;

const state: State = loadState();
const stage = document.querySelector<HTMLElement>('[data-stage]')!;
const canvas = document.createElement('canvas');
canvas.className = 'tool-canvas';
stage.append(canvas);
const ctx = canvas.getContext('2d')!;

/** The logo in use, a black raster of it (for the distance field) and one in the logo colour (the core). */
let logo: Logo | null = null;
let logoVersion = 0;
let maskImg: HTMLImageElement | null = null;
let coreImg: HTMLImageElement | null = null;
let coreKey = '';
let field: Field | null = null;
let fieldKey = '';
let art: Artwork = { layers: [], core: null };
/** Screen pixels per canvas unit in the preview. */
let viewScale = 1;

const panel = createPanel(state, {
  change: () => schedule(),
  logoFile: (file) => { void readLogoFile(file); },
  clearLogo: () => { state.logo.svg = null; void setLogo(null).then(() => { panel.refresh(); schedule(); }); },
  exportSvg: () => download(new Blob([toSvg(state, art)], { type: 'image/svg+xml' }), 'halftone.svg'),
  exportPng: () => { toPng(state, art, state.canvas.unit === 'mm' ? PNG_PX_PER_MM : 1).then((b) => pngWithSettings(b, state)).then((b) => download(b, 'halftone.png'), (e: Error) => toast(e.message, 'error')); },
  settingsFile: (file) => { void readSettingsFile(file); },
  reset: () => {
    const d = defaults();
    for (const k of Object.keys(d) as (keyof State)[]) Object.assign(state[k], d[k]);
    void setLogo(null).then(() => { panel.refresh(); schedule(); });
  },
});
document.querySelector('[data-panel]')!.replaceWith(panel.el);

async function setLogo(text: string | null): Promise<void> {
  const parsed = parseLogo(text ?? DEMO_SVG);
  const img = await loadImage(logoDocument(parsed, '#000000', 1024));
  logo = parsed;
  maskImg = img;
  logoVersion++;
  coreImg = null;
  coreKey = '';
}

async function readLogoFile(file: File): Promise<void> {
  try {
    if (file.size > MAX_SVG_BYTES) throw new Error('The SVG is over 2 MB.');
    const text = await file.text();
    await setLogo(text);
    state.logo.svg = text;
    panel.setLogoError(undefined);
    panel.refresh();
    schedule();
  } catch (e) {
    panel.setLogoError(e instanceof Error ? e.message : 'This file could not be read.');
  }
}

/** Takes every setting, the logo included, from a file exported here. */
async function readSettingsFile(file: File): Promise<void> {
  try {
    const saved = await settingsFromFile(file);
    if (!saved) throw new Error(`${file.name} carries no halftone settings.`);
    for (const k of Object.keys(saved) as (keyof State)[]) Object.assign(state[k], saved[k]);
    await setLogo(state.logo.svg).catch(() => { state.logo.svg = null; return setLogo(null); });
    panel.setLogoError(undefined);
    panel.refresh();
    schedule();
    toast(`Settings loaded from ${file.name}.`);
  } catch (e) {
    toast(e instanceof Error ? e.message : 'This file could not be read.', 'error');
  }
}

/** The core's raster follows the logo colour; it arrives a moment after the colour changes. */
function ensureCore(): void {
  if (!logo) return;
  const key = `${logoVersion}:${state.logo.color}`;
  if (key === coreKey) return;
  coreKey = key;
  loadImage(logoDocument(logo, state.logo.color, 2048)).then((img) => { if (key === coreKey) { coreImg = img; schedule(); } }, () => { /* the halo still shows */ });
}

function currentField(): Field | null {
  if (!state.logo.show || !logo || !maskImg) return null;
  const { w, h } = state.canvas;
  const key = [logoVersion, w, h, state.logo.x, state.logo.y, state.logo.size, state.logo.rotation].join(',');
  if (key !== fieldKey) { field = buildField(maskImg, state, logo); fieldKey = key; }
  return field;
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
  const lattice = latticeFor(state);
  const estimate = estimateDots(state, lattice);
  if (estimate > MAX_DOTS) {
    panel.setStatus(`About ${estimate.toLocaleString('en')} shapes is too many to draw. Raise Cell or shrink the canvas.`);
    return;
  }
  ensureCore();
  const built = buildLayers(state, currentField());
  art = { layers: built.layers, core: state.logo.show && state.logo.core && logo ? { logo, img: coreImg } : null };

  const { w, h } = state.canvas;
  const n = state.canvas.tiles ? 2 : 1;
  const room = stage.getBoundingClientRect();
  viewScale = Math.max(0.01, Math.min((room.width - 48) / (w * n), (room.height - 48) / (h * n)));
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.style.width = `${w * n * viewScale}px`;
  canvas.style.height = `${h * n * viewScale}px`;
  canvas.width = Math.round(w * n * viewScale * dpr);
  canvas.height = Math.round(h * n * viewScale * dpr);
  for (let ty = 0; ty < n; ty++) {
    for (let tx = 0; tx < n; tx++) {
      ctx.setTransform(viewScale * dpr, 0, 0, viewScale * dpr, tx * w * viewScale * dpr, ty * h * viewScale * dpr);
      paint(ctx, state, art);
    }
  }
  const pitch = (v: number) => (Math.round(v * 100) / 100).toString();
  // A seamless tile moves the angle to the nearest one that repeats: show the angle in use.
  const turned = state.canvas.seamless && lattice.angle !== 0 ? ` · angle ${pitch((lattice.angle * 180) / Math.PI)}°` : '';
  panel.setStatus(`${built.dots.toLocaleString('en')} shapes · ${w} × ${h} ${state.canvas.unit} · pitch ${pitch(lattice.px)} × ${pitch(lattice.py)} ${state.canvas.unit}${turned}`);
}

// Drag the logo on the canvas.
let grab: { dx: number; dy: number } | null = null;
const toUnits = (e: PointerEvent) => {
  const r = canvas.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / viewScale) % state.canvas.w, y: ((e.clientY - r.top) / viewScale) % state.canvas.h };
};
canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || !state.logo.show || !logo) return;
  const p = toUnits(e);
  const at = placement(state, logo);
  grab = { dx: at.cx - p.x, dy: at.cy - p.y };
  canvas.setPointerCapture(e.pointerId);
  e.preventDefault();
});
canvas.addEventListener('pointermove', (e) => {
  if (!grab) return;
  const p = toUnits(e);
  const clamp = (v: number) => Math.min(1, Math.max(0, Math.round(v * 1000) / 1000));
  state.logo.x = clamp((p.x + grab.dx) / state.canvas.w);
  state.logo.y = clamp((p.y + grab.dy) / state.canvas.h);
  panel.refresh();
  schedule();
});
const release = () => { grab = null; };
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);

// An export dropped on the preview brings its settings back.
stage.addEventListener('dragover', (e) => { e.preventDefault(); });
stage.addEventListener('drop', (e) => {
  e.preventDefault();
  const file = e.dataTransfer?.files[0];
  if (file) void readSettingsFile(file);
});

new ResizeObserver(() => schedule()).observe(stage);

setLogo(state.logo.svg)
  .catch(() => { state.logo.svg = null; return setLogo(null); })
  .then(() => { panel.refresh(); schedule(); });
schedule();
