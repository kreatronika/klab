/**
 * The logo: a dropped SVG reduced to one ink colour, its placement on the canvas, a raster of it for
 * the preview's vector core, and its signed distance field for the halo.
 */
import type { Field } from './engine';
import { fieldSampler, signedDistance } from './sdf';
import type { State } from './state';
import type { Logo } from '../../shared/tool/mark';

export { DEMO_SVG, loadImage, logoDocument, logoMarkup, MAX_SVG_BYTES, parseLogo, type Logo } from '../../shared/tool/mark';

/** Where the logo sits: its centre, its drawn size and its turn, in canvas units. */
export function placement(s: State, logo: Logo) {
  const w = s.logo.size * s.canvas.w;
  return { cx: s.logo.x * s.canvas.w, cy: s.logo.y * s.canvas.h, w, h: (w * logo.vb.h) / logo.vb.w, rot: (s.logo.rotation * Math.PI) / 180 };
}

/** Draws the logo's raster where the state puts it; `ctx` is in canvas units. */
export function drawLogo(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, img: CanvasImageSource, s: State, logo: Logo): void {
  const p = placement(s, logo);
  ctx.save();
  ctx.translate(p.cx, p.cy);
  ctx.rotate(p.rot);
  ctx.drawImage(img, -p.w / 2, -p.h / 2, p.w, p.h);
  ctx.restore();
}

/** The SVG transform that puts the logo's own coordinates where the state puts it. */
export function logoTransform(s: State, logo: Logo): string {
  const p = placement(s, logo);
  const k = p.w / logo.vb.w;
  const n = (v: number) => Math.round(v * 1000) / 1000;
  return `translate(${n(p.cx)} ${n(p.cy)}) rotate(${n(s.logo.rotation)}) scale(${n(k)}) translate(${n(-logo.vb.x - logo.vb.w / 2)} ${n(-logo.vb.y - logo.vb.h / 2)})`;
}

/** Longer side of the raster the distance field is measured on. */
const FIELD_PX = 720;

/** The logo's signed distance field over the whole canvas, in canvas units. */
export function buildField(img: CanvasImageSource, s: State, logo: Logo): Field {
  const { w, h } = s.canvas;
  const scale = FIELD_PX / Math.max(w, h);
  const fw = Math.max(2, Math.round(w * scale));
  const fh = Math.max(2, Math.round(h * scale));
  const canvas = document.createElement('canvas');
  canvas.width = fw;
  canvas.height = fh;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.scale(scale, scale);
  drawLogo(ctx, img, s, logo);
  const rgba = ctx.getImageData(0, 0, fw, fh).data;
  const mask = new Uint8Array(fw * fh);
  for (let i = 0; i < mask.length; i++) mask[i] = rgba[i * 4 + 3] > 127 ? 1 : 0;
  return { sample: fieldSampler(signedDistance(mask, fw, fh), fw, fh, scale) };
}
