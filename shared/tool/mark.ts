/** A dropped SVG mark: read, normalised, and drawn as a standalone document or a raster. */

export interface Logo {
  /** The SVG's content with every fill and stroke set to `currentColor` (or, with `keepColors`, to its own colour). */
  inner: string;
  vb: { x: number; y: number; w: number; h: number };
}

/** Shown until a logo is dropped: a ring and a cross. */
export const DEMO_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 250 130"><circle cx="65" cy="65" r="42" fill="none" stroke="#000" stroke-width="20"/>' +
  '<path d="M145 25l80 80M225 25l-80 80" fill="none" stroke="#000" stroke-width="20" stroke-linecap="round"/></svg>';

export const MAX_SVG_BYTES = 2 * 1024 * 1024;
const SHAPES = 'path,rect,circle,ellipse,polygon,polyline,line,text,use';
const INK = 'currentColor';

/**
 * Reads an SVG and normalises it: scripts, embedded pages and images are dropped, each shape's
 * computed fill and stroke become the ink (or none; with `keepColors` they stay as drawn), and styles are flattened to attributes so the
 * result survives being pasted into another document. Throws when the text is not a usable SVG.
 */
export function parseLogo(text: string, keepColors = false): Logo {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  if (doc.querySelector('parsererror') || doc.documentElement.nodeName.toLowerCase() !== 'svg') throw new Error('This file is not a readable SVG.');
  const svg = document.importNode(doc.documentElement, true) as unknown as SVGSVGElement;
  svg.querySelectorAll('script,foreignObject,image,iframe,metadata,title,desc').forEach((el) => el.remove());

  // Computed styles need the element in the document.
  const host = document.createElement('div');
  host.style.cssText = 'position:absolute;left:-99999px;top:0;width:10px;height:10px;overflow:hidden;visibility:hidden';
  host.append(svg);
  document.body.append(host);
  try {
    let vb = svg.viewBox.baseVal && svg.viewBox.baseVal.width > 0
      ? { x: svg.viewBox.baseVal.x, y: svg.viewBox.baseVal.y, w: svg.viewBox.baseVal.width, h: svg.viewBox.baseVal.height }
      : null;
    if (!vb) {
      const w = parseFloat(svg.getAttribute('width') ?? '');
      const h = parseFloat(svg.getAttribute('height') ?? '');
      if (w > 0 && h > 0) vb = { x: 0, y: 0, w, h };
      else { const b = svg.getBBox(); vb = { x: b.x, y: b.y, w: b.width, h: b.height }; }
    }
    if (!(vb.w > 0 && vb.h > 0)) throw new Error('This SVG has no size.');

    let drawn = 0;
    svg.querySelectorAll<SVGElement>(SHAPES).forEach((el) => {
      const cs = getComputedStyle(el);
      if (cs.display === 'none') { el.remove(); return; }
      const fill = cs.fill !== 'none' && cs.fillOpacity !== '0';
      const stroke = cs.stroke !== 'none' && cs.strokeOpacity !== '0' && parseFloat(cs.strokeWidth) > 0;
      const attrs: Record<string, string> = { fill: fill ? (keepColors ? cs.fill : INK) : 'none', stroke: stroke ? (keepColors ? cs.stroke : INK) : 'none', 'fill-rule': cs.fillRule };
      if (stroke) Object.assign(attrs, { 'stroke-width': String(parseFloat(cs.strokeWidth)), 'stroke-linecap': cs.strokeLinecap, 'stroke-linejoin': cs.strokeLinejoin, 'stroke-miterlimit': cs.strokeMiterlimit });
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
      if (!el.closest('defs,clipPath,mask') && (fill || stroke)) drawn++;
    });
    if (!drawn) throw new Error('This SVG has nothing to draw.');

    svg.querySelectorAll('style').forEach((el) => el.remove());
    svg.querySelectorAll('*').forEach((el) => {
      for (const a of [...el.attributes]) {
        const name = a.name.toLowerCase();
        if (name.startsWith('on') || name === 'style' || name === 'class' || name === 'opacity' || name === 'fill-opacity' || name === 'stroke-opacity') el.removeAttribute(a.name);
        // An editor's own namespace (affinity:id, inkscape:label…) is not declared in the documents built from this markup.
        else if (name.includes(':') && !name.startsWith('xlink:') && !name.startsWith('xml:')) el.removeAttribute(a.name);
        else if ((name === 'href' || name === 'xlink:href') && !a.value.startsWith('#')) el.removeAttribute(a.name);
      }
    });
    return { inner: svg.innerHTML, vb };
  } finally {
    host.remove();
  }
}

/** The logo as a standalone SVG document in one colour, `px` on its longer side. */
export function logoDocument(logo: Logo, color: string, px: number): string {
  const { x, y, w, h } = logo.vb;
  const k = px / Math.max(w, h);
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${Math.round(w * k)}" height="${Math.round(h * k)}" viewBox="${x} ${y} ${w} ${h}">${logo.inner.replaceAll(INK, color)}</svg>`;
}

/** The logo's content in one colour, for pasting into the export. */
export const logoMarkup = (logo: Logo, color: string) => logo.inner.replaceAll(INK, color);

export function loadImage(svg: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('This SVG could not be drawn.')); };
    img.src = url;
  });
}
