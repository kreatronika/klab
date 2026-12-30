/** Painting one tile on a canvas, and the same tile as an SVG document or a PNG. */
import { copies, unitSize, type Instance } from './engine';
import type { State } from './state';

export interface Artwork {
  items: Instance[];
  /** The motif's viewBox. */
  vb: { x: number; y: number; w: number; h: number };
  /** The motif's SVG content, one per palette index. */
  markup: string[];
  /** A raster of the motif per palette index (null until it has loaded). */
  imgs: (CanvasImageSource | null)[];
}

/** Each motif with the moves that bring it back across the tile's edges. */
function* drawn(s: State, art: Artwork): Generator<{ m: Instance; x: number; y: number; k: number }> {
  const u = unitSize(art.vb);
  const half = Math.hypot(u.w, u.h) / 2;
  for (const m of art.items) {
    const k = s.motif.size * m.scale;
    if (!(k > 0)) continue;
    for (const [dx, dy] of copies(m.x, m.y, half * k, s.tile.w, s.tile.h)) yield { m, x: m.x + dx, y: m.y + dy, k };
  }
}

/** Paints one tile; `ctx` is already scaled to the tile's unit. */
export function paint(ctx: CanvasRenderingContext2D, s: State, art: Artwork): void {
  const { w, h } = s.tile;
  const u = unitSize(art.vb);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  ctx.fillStyle = s.tile.background;
  ctx.fillRect(0, 0, w, h);
  for (const { m, x, y, k } of drawn(s, art)) {
    const img = art.imgs[m.color];
    if (!img) continue;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((m.rot * Math.PI) / 180);
    ctx.scale(m.flip ? -k : k, k);
    ctx.drawImage(img, -u.w / 2, -u.h / 2, u.w, u.h);
    ctx.restore();
  }
  ctx.restore();
}

/**
 * One tile, sized in its unit and clipped to its frame: the motif is defined once per colour and
 * every placement is a `<use>` of it, so the file stays small and the motif can be swapped in one place.
 */
export function toSvg(s: State, art: Artwork): string {
  const { w, h } = s.tile;
  const n = (v: number) => Math.round(v * 1000) / 1000;
  const { vb } = art;
  const unit = 1 / Math.max(vb.w, vb.h);
  const len = s.tile.unit === 'mm' ? 'mm' : '';
  const used = [...new Set(art.items.map((m) => m.color))].sort();
  const out = [
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}${len}" height="${h}${len}" viewBox="0 0 ${w} ${h}">`,
    '<defs>',
    `<clipPath id="tile"><rect width="${w}" height="${h}"/></clipPath>`,
    // Each motif is centred on the origin with its longer side one unit long.
    ...used.map((c) => `<g id="motif-${c + 1}" transform="scale(${unit}) translate(${n(-vb.x - vb.w / 2)} ${n(-vb.y - vb.h / 2)})">${art.markup[c]}</g>`),
    '</defs>',
    '<g id="pattern" clip-path="url(#tile)">',
    `<rect id="background" width="${w}" height="${h}" fill="${s.tile.background}"/>`,
  ];
  for (const { m, x, y, k } of drawn(s, art)) {
    out.push(`<use xlink:href="#motif-${m.color + 1}" transform="translate(${n(x)} ${n(y)}) rotate(${n(m.rot)}) scale(${n(m.flip ? -k : k)} ${n(k)})"/>`);
  }
  out.push('</g>', '</svg>');
  return out.join('\n');
}

/** Largest side of an exported PNG. */
const MAX_PNG = 8192;

/** Most pixels an iPhone or iPad gives one canvas; past it the picture comes out blank. */
const MAX_IOS_AREA = 4096 * 4096;
const isIos = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.userAgent.includes('Mac') && navigator.maxTouchPoints > 1);

/** Pixels per unit of the tile an export really gets: `scale`, or less when the picture would pass the limits. */
export function pngScale(s: State, scale: number, maxArea = Infinity): number {
  const { w, h } = s.tile;
  return Math.min(scale, MAX_PNG / Math.max(w, h), Math.sqrt(maxArea / (w * h)));
}
export const deviceArea = () => (isIos() ? MAX_IOS_AREA : Infinity);

/** `k` is pixels per unit of the tile, from `pngScale`. */
export function toPng(s: State, art: Artwork, k: number): Promise<Blob> {
  const { w, h } = s.tile;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * k);
  canvas.height = Math.round(h * k);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(k, k);
  paint(ctx, s, art);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The PNG could not be made.'))), 'image/png'));
}
