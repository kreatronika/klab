/** Painting the layers on a canvas, and the same layers as an SVG document or a PNG. */
import type { Layer } from './engine';
import { drawLogo, logoMarkup, logoTransform, type Logo } from './logo';
import { settingsElement } from './settings';
import type { State } from './state';

export interface Artwork {
  layers: Layer[];
  /** The logo's vector core: its outlines, and a raster in the logo colour once it has loaded (null: no core). */
  core: { logo: Logo; img: CanvasImageSource | null } | null;
}

/** The core's raster in one flat colour, kept per raster until the colour changes. */
const tinted = new WeakMap<object, { color: string; canvas: HTMLCanvasElement }>();
function tint(img: CanvasImageSource, color: string): CanvasImageSource {
  const hit = tinted.get(img);
  if (hit?.color === color) return hit.canvas;
  const src = img as HTMLImageElement;
  const canvas = document.createElement('canvas');
  canvas.width = src.naturalWidth || src.width;
  canvas.height = src.naturalHeight || src.height;
  const c = canvas.getContext('2d')!;
  c.drawImage(img, 0, 0, canvas.width, canvas.height);
  c.globalCompositeOperation = 'source-in';
  c.fillStyle = color;
  c.fillRect(0, 0, canvas.width, canvas.height);
  tinted.set(img, { color, canvas });
  return canvas;
}

/**
 * Where the core's shadow copies sit, as shares of the shadow's move: the far end alone, or (joined)
 * a run of copies no more than `step` millimetres apart, which reads as one solid block.
 */
function shadowSteps(s: State, step: number, most: number): number[] {
  if (!s.shadow.join) return [1];
  const n = Math.max(1, Math.min(most, Math.ceil(Math.hypot(s.shadow.x, s.shadow.y) / step)));
  return Array.from({ length: n }, (_, i) => (i + 1) / n);
}
const hasShadow = (s: State) => s.shadow.on && (s.shadow.x !== 0 || s.shadow.y !== 0);

/** Paints one tile; `ctx` is already scaled to canvas units. */
export function paint(ctx: CanvasRenderingContext2D, s: State, art: Artwork): void {
  const { w, h } = s.canvas;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  ctx.fillStyle = s.gradient.background;
  ctx.fillRect(0, 0, w, h);
  if (art.core?.img && hasShadow(s)) {
    // Copies three quarters of a device pixel apart leave no steps on screen.
    const shade = tint(art.core.img, s.shadow.color);
    const t = ctx.getTransform();
    for (const f of shadowSteps(s, 0.75 / Math.hypot(t.a, t.b), 400)) {
      ctx.save();
      ctx.translate(s.shadow.x * f, s.shadow.y * f);
      drawLogo(ctx, shade, s, art.core.logo);
      ctx.restore();
    }
  }
  for (const l of art.layers) {
    ctx.fillStyle = l.color;
    ctx.fill(new Path2D(l.d));
  }
  if (art.core?.img) drawLogo(ctx, art.core.img, s, art.core.logo);
  ctx.restore();
}

/** Named layers, one path per colour, opaque fills only, clipped to the frame; sized in the canvas unit. Carries the settings. */
export function toSvg(s: State, art: Artwork): string {
  const { w, h } = s.canvas;
  // Pixels are SVG's own unit: no suffix.
  const unit = s.canvas.unit === 'mm' ? 'mm' : '';
  const out = [
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}${unit}" height="${h}${unit}" viewBox="0 0 ${w} ${h}">`,
    settingsElement(s),
    `<defs><clipPath id="frame"><rect width="${w}" height="${h}"/></clipPath></defs>`,
    '<g id="artwork" clip-path="url(#frame)">',
    `<rect id="background" width="${w}" height="${h}" fill="${s.gradient.background}"/>`,
  ];
  if (art.core && hasShadow(s)) {
    // The core's shadow: the logo again in the shadow colour; joined, as copies 0.2 mm apart.
    const n = (v: number) => Math.round(v * 1000) / 1000;
    const place = logoTransform(s, art.core.logo);
    out.splice(2, 0, `<defs><g id="logo-core-shade">${logoMarkup(art.core.logo, s.shadow.color)}</g></defs>`);
    out.push(
      '<g id="logo-core-shadow">',
      ...shadowSteps(s, 0.2, 240).map((f) => `<use xlink:href="#logo-core-shade" transform="translate(${n(s.shadow.x * f)} ${n(s.shadow.y * f)}) ${place}"/>`),
      '</g>',
    );
  }
  out.push(...art.layers.map((l) => `<path id="${l.id}" fill="${l.color}" d="${l.d}"/>`));
  if (art.core) out.push(`<g id="logo-core" transform="${logoTransform(s, art.core.logo)}">${logoMarkup(art.core.logo, s.logo.color)}</g>`);
  out.push('</g>', '</svg>');
  return out.join('\n');
}

/** Largest side of an exported PNG. */
const MAX_PNG = 8192;

/** `scale` is pixels per millimetre (lowered when the longer side would pass the limit). */
export function toPng(s: State, art: Artwork, scale: number): Promise<Blob> {
  const { w, h } = s.canvas;
  const k = Math.min(scale, MAX_PNG / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * k);
  canvas.height = Math.round(h * k);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(k, k);
  paint(ctx, s, art);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The PNG could not be made.'))), 'image/png'));
}

export { download } from '../../shared/tool/download';
