import { h, uid, type UiControl } from './dom';

export interface SliderOptions {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  format?: (v: number) => string;
  onChange: (v: number) => void;
}

/** A labelled range with its formatted value; `--ui-fill` drives the filled part of the track. */
export function slider(o: SliderOptions): UiControl<number> {
  const el = h('div', 'ui-field ui-slider');
  const id = uid('slider');
  const head = h('div', 'ui-field-head');
  const label = h('label', 'ui-label', o.label);
  label.htmlFor = id;
  const out = h('output', 'ui-value');
  out.setAttribute('for', id);
  out.setAttribute('aria-hidden', 'true'); // aria-valuetext carries the value; no live re-announce per tick
  head.append(label, out);
  const input = h('input', 'ui-range');
  input.type = 'range';
  input.id = id;
  input.min = String(o.min);
  input.max = String(o.max);
  input.step = String(o.step);
  el.append(head, input);

  const format = o.format ?? String;
  const show = (v: number) => {
    input.value = String(v);
    const text = format(v);
    out.textContent = text;
    input.setAttribute('aria-valuetext', text);
    const span = o.max - o.min;
    el.style.setProperty('--ui-fill', `${span > 0 ? ((v - o.min) / span) * 100 : 0}%`);
  };
  show(o.value);

  const ac = new AbortController();
  input.addEventListener('input', () => {
    const v = Number(input.value);
    show(v);
    o.onChange(v);
  }, { signal: ac.signal });
  return { el, set: show, destroy: () => { ac.abort(); el.remove(); } };
}
