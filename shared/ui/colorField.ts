import { h, uid, type UiControl } from './dom';

export interface ColorFieldOptions {
  label: string;
  /** `#rrggbb`. */
  value: string;
  onChange: (v: string) => void;
}

/** A native colour input drawn as a square swatch, with its hex beside it. */
export function colorField(o: ColorFieldOptions): UiControl<string> {
  const el = h('div', 'ui-color');
  const id = uid('color');
  const label = h('label', 'ui-label', o.label);
  label.htmlFor = id;
  const hex = h('span', 'ui-value');
  hex.setAttribute('aria-hidden', 'true');
  const input = h('input', 'ui-swatch');
  input.type = 'color';
  input.id = id;
  el.append(label, hex, input);

  const show = (v: string) => { input.value = v; hex.textContent = input.value.toUpperCase(); };
  show(o.value);
  const ac = new AbortController();
  input.addEventListener('input', () => { show(input.value); o.onChange(input.value); }, { signal: ac.signal });
  return { el, set: show, destroy: () => { ac.abort(); el.remove(); } };
}
