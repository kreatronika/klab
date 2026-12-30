import { h, uid, type UiControl } from './dom';

export interface ToggleOptions {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}

/** An on/off switch (`role="switch"` button) with its label to the left; the label clicks it too. */
export function toggle(o: ToggleOptions): UiControl<boolean> {
  const el = h('div', 'ui-toggle');
  const id = uid('switch');
  const label = h('label', 'ui-label', o.label);
  label.htmlFor = id;
  const sw = h('button', 'ui-switch');
  sw.type = 'button';
  sw.id = id;
  sw.setAttribute('role', 'switch');
  sw.append(h('span', 'ui-switch-knob'));
  el.append(label, sw);

  let on = o.value;
  const show = (v: boolean) => { on = v; sw.setAttribute('aria-checked', String(v)); };
  show(on);
  const ac = new AbortController();
  sw.addEventListener('click', () => { show(!on); o.onChange(on); }, { signal: ac.signal });
  return { el, set: show, destroy: () => { ac.abort(); el.remove(); } };
}
