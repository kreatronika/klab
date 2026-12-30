import { h, uid, type UiControl } from './dom';

export interface TextFieldOptions {
  label: string;
  value: string;
  maxLength?: number;
  placeholder?: string;
  onChange: (v: string) => void;
}

/** A single-line text input; with `maxLength` the head shows a live count. */
export function textField(o: TextFieldOptions): UiControl<string> {
  const el = h('div', 'ui-field');
  const id = uid('text');
  const head = h('div', 'ui-field-head');
  const label = h('label', 'ui-label', o.label);
  label.htmlFor = id;
  head.append(label);
  const input = h('input', 'ui-input');
  input.type = 'text';
  input.id = id;
  input.autocomplete = 'off';
  if (o.placeholder) input.placeholder = o.placeholder;
  let count: HTMLSpanElement | undefined;
  if (o.maxLength !== undefined) {
    input.maxLength = o.maxLength;
    count = h('span', 'ui-value');
    count.setAttribute('aria-hidden', 'true');
    head.append(count);
  }
  el.append(head, input);

  const showCount = () => { if (count) count.textContent = `${input.value.length}/${o.maxLength}`; };
  const show = (v: string) => { input.value = v; showCount(); };
  show(o.value);
  const ac = new AbortController();
  input.addEventListener('input', () => { showCount(); o.onChange(input.value); }, { signal: ac.signal });
  return { el, set: show, destroy: () => { ac.abort(); el.remove(); } };
}
