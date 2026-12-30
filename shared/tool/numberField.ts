/** A typed number with a unit beside its label, for values a slider cannot hit exactly. */
import { h, uid } from '../ui/dom';
import type { UiControl } from '../ui';

export interface NumberFieldOptions {
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (v: number) => void;
}

/**
 * Reports every valid value while typing; leaving the field (or Enter) clamps what is there to
 * `min`..`max`, and text that is not a number goes back to the last value.
 */
export function numberField(o: NumberFieldOptions): UiControl<number> {
  const el = h('div', 'ui-field');
  const id = uid('number');
  const head = h('div', 'ui-field-head');
  const label = h('label', 'ui-label', o.label);
  label.htmlFor = id;
  head.append(label, h('span', 'ui-value', o.unit));
  const input = h('input', 'ui-input tool-number');
  input.type = 'number';
  input.id = id;
  input.min = String(o.min);
  input.max = String(o.max);
  input.step = String(o.step);
  input.inputMode = 'decimal';
  el.append(head, input);

  let current = o.value;
  const show = (v: number) => { current = v; input.value = String(v); };
  show(o.value);
  const ac = new AbortController();
  const opts = { signal: ac.signal };
  input.addEventListener('input', () => {
    const v = input.valueAsNumber;
    if (!Number.isFinite(v) || v < o.min || v > o.max) return;
    current = v;
    o.onChange(v);
  }, opts);
  const commit = () => {
    const v = input.valueAsNumber;
    const next = Number.isFinite(v) ? Math.min(o.max, Math.max(o.min, v)) : current;
    const changed = next !== current;
    show(next);
    if (changed) o.onChange(next);
  };
  input.addEventListener('blur', commit, opts);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') commit(); }, opts);
  return {
    el,
    // A refresh must not rewrite what is being typed.
    set: (v) => { if (document.activeElement !== input) show(v); else current = v; },
    destroy: () => { ac.abort(); el.remove(); },
  };
}
