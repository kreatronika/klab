/**
 * A fade curve editor: drag points on a graph (x = position, y = density). Click the graph to add a
 * point; click a point to select it, then Delete (or the Delete point button, a double-click or a
 * right-click) removes it. Presets, smooth / straight segments, flip and reverse below.
 */
import { button, segmented, type UiControl } from '../../shared/ui';
import { h } from '../../shared/ui/dom';
import { cloneCurve, CURVE_PRESETS, evalCurve, type Curve, type CurveMode } from './curve';

export interface CurveEditorOptions {
  label: string;
  /** Captions under the graph's left and right ends. */
  from: string;
  to: string;
  value: Curve;
  onChange: (c: Curve) => void;
}

const NS = 'http://www.w3.org/2000/svg';
const W = 272;
const H = 148;
const PAD = 10;
const GAP = 0.01;
const svgEl = <K extends keyof SVGElementTagNameMap>(tag: K, cls?: string) => {
  const el = document.createElementNS(NS, tag);
  if (cls) el.setAttribute('class', cls);
  return el;
};

export function curveEditor(o: CurveEditorOptions): UiControl<Curve> {
  let curve = cloneCurve(o.value);
  const el = h('div', 'ui-field ht-curve');
  el.append(h('span', 'ui-label', o.label));

  const svg = svgEl('svg', 'ht-curve-graph');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('role', 'img');
  svg.setAttribute('tabindex', '0');
  svg.setAttribute('aria-label', `${o.label}: drag the points, Delete removes the selected one`);
  const grid = svgEl('path', 'ht-curve-grid');
  let g = '';
  for (let i = 0; i <= 4; i++) {
    const x = PAD + ((W - 2 * PAD) * i) / 4;
    const y = PAD + ((H - 2 * PAD) * i) / 4;
    g += `M${x},${PAD}V${H - PAD}M${PAD},${y}H${W - PAD}`;
  }
  grid.setAttribute('d', g);
  const area = svgEl('path', 'ht-curve-area');
  const line = svgEl('path', 'ht-curve-line');
  const dots = svgEl('g');
  svg.append(grid, area, line, dots);

  const caption = h('div', 'ht-curve-caption');
  caption.append(h('span', undefined, o.from), h('span', undefined, o.to));

  const sx = (x: number) => PAD + x * (W - 2 * PAD);
  const sy = (y: number) => H - PAD - y * (H - 2 * PAD);
  const draw = () => {
    let d = '';
    for (let i = 0; i <= 90; i++) d += `${i ? 'L' : 'M'}${sx(i / 90).toFixed(1)},${sy(evalCurve(curve, i / 90)).toFixed(1)}`;
    line.setAttribute('d', d);
    area.setAttribute('d', `${d}L${sx(1)},${sy(0)}L${sx(0)},${sy(0)}z`);
    dots.replaceChildren(...curve.pts.map((p, i) => {
      const c = svgEl('circle', i === sel ? 'ht-curve-pt is-selected' : 'ht-curve-pt');
      c.setAttribute('cx', String(sx(p.x)));
      c.setAttribute('cy', String(sy(p.y)));
      c.setAttribute('r', '6');
      c.dataset.i = String(i);
      return c;
    }));
  };
  /** The selected point, or -1. */
  let sel = -1;
  const mark = () => { draw(); del.el.toggleAttribute('disabled', sel < 0 || curve.pts.length <= 2); };
  const emit = () => { mark(); o.onChange(cloneCurve(curve)); };
  const remove = (i: number) => {
    if (i < 0 || i >= curve.pts.length || curve.pts.length <= 2) return;
    curve.pts.splice(i, 1);
    sel = -1;
    emit();
  };
  const del = button({ label: 'Delete point', variant: 'ghost', title: 'Delete the selected point (Del)', onClick: () => remove(sel) });

  const modeCtl = segmented<CurveMode>({
    label: 'Segments',
    options: [{ value: 'smooth', label: 'Smooth' }, { value: 'linear', label: 'Straight' }],
    value: curve.mode,
    onChange: (m) => { curve.mode = m; emit(); },
  });
  const presets = h('div', 'ht-curve-presets');
  const buttons = [
    ...CURVE_PRESETS.map((p) => button({ label: p.label, onClick: () => { curve = cloneCurve(p.curve); sel = -1; modeCtl.set(curve.mode); emit(); } })),
    button({ label: 'Flip', title: 'Swap full and empty', onClick: () => { curve.pts.forEach((p) => { p.y = 1 - p.y; }); emit(); } }),
    button({ label: 'Reverse', title: 'Swap start and end', onClick: () => { curve.pts = curve.pts.map((p) => ({ x: 1 - p.x, y: p.y })).reverse(); sel = sel < 0 ? -1 : curve.pts.length - 1 - sel; emit(); } }),
  ];
  presets.append(...buttons.map((b) => b.el));
  el.append(svg, caption, del.el, presets, modeCtl.el);

  const ac = new AbortController();
  const opts = { signal: ac.signal };
  let drag = -1;
  let last = 0;
  const at = (e: PointerEvent | MouseEvent) => {
    const r = svg.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    const y = ((e.clientY - r.top) / r.height) * H;
    return { x: Math.min(1, Math.max(0, (x - PAD) / (W - 2 * PAD))), y: Math.min(1, Math.max(0, (H - PAD - y) / (H - 2 * PAD))) };
  };
  const move = (i: number, p: { x: number; y: number }) => {
    const lo = i > 0 ? curve.pts[i - 1].x + GAP : 0;
    const hi = i < curve.pts.length - 1 ? curve.pts[i + 1].x - GAP : 1;
    curve.pts[i] = { x: Math.min(hi, Math.max(lo, p.x)), y: p.y };
  };
  svg.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    svg.focus({ preventScroll: true });
    const hit = (e.target as Element).closest<SVGElement>('.ht-curve-pt');
    if (hit) {
      drag = Number(hit.dataset.i);
      // The pointer is captured, so the browser reports no double-click on the point itself.
      if (drag === sel && e.timeStamp - last < 350) { drag = -1; remove(sel); e.preventDefault(); return; }
      last = e.timeStamp;
      sel = drag;
      mark();
    } else {
      // A new point where the graph was pressed, kept clear of its neighbours.
      const p = at(e);
      let i = curve.pts.findIndex((q) => q.x > p.x);
      if (i < 0) i = curve.pts.length;
      const lo = i > 0 ? curve.pts[i - 1].x + GAP : 0;
      const hi = i < curve.pts.length ? curve.pts[i].x - GAP : 1;
      if (hi < lo) return;
      curve.pts.splice(i, 0, { x: Math.min(hi, Math.max(lo, p.x)), y: p.y });
      drag = sel = i;
      last = 0;
      emit();
    }
    svg.setPointerCapture(e.pointerId);
    e.preventDefault();
  }, opts);
  svg.addEventListener('pointermove', (e) => {
    if (drag < 0) return;
    last = 0;
    move(drag, at(e));
    emit();
  }, opts);
  const end = () => { drag = -1; };
  svg.addEventListener('pointerup', end, opts);
  svg.addEventListener('pointercancel', end, opts);
  svg.addEventListener('contextmenu', (e) => {
    const hit = (e.target as Element).closest<SVGElement>('.ht-curve-pt');
    if (!hit) return;
    e.preventDefault();
    remove(Number(hit.dataset.i));
  }, opts);
  svg.addEventListener('keydown', (e) => {
    if (e.key !== 'Delete' && e.key !== 'Backspace') return;
    e.preventDefault();
    remove(sel);
  }, opts);

  mark();
  return {
    el,
    set: (c) => { curve = cloneCurve(c); if (sel >= curve.pts.length) sel = -1; modeCtl.set(curve.mode); mark(); },
    destroy: () => { ac.abort(); modeCtl.destroy(); del.destroy(); buttons.forEach((b) => b.destroy()); el.remove(); },
  };
}
