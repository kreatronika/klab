import { h, icon, type UiControl } from './dom';

export interface ButtonOptions {
  label: string;
  /** Inline SVG markup (author constant), e.g. from `ICONS` in `./icons`. */
  icon?: string;
  /** Shows the icon alone: the label stays the button's accessible name and becomes its tooltip
   *  unless `title` says otherwise. Needs `icon`. */
  iconOnly?: boolean;
  variant?: 'solid' | 'ghost' | 'outline';
  onClick: () => void;
  title?: string;
  /** A button that stays down: its state, changed later through `aria-pressed`. */
  pressed?: boolean;
}

/** A plain action button; `set(label)` changes its text. The element is the `<button>` itself. */
export function button(o: ButtonOptions): UiControl<string> {
  const el = h('button', 'ui-btn');
  el.type = 'button';
  el.dataset.variant = o.variant ?? 'outline';
  const iconOnly = !!(o.iconOnly && o.icon);
  if (iconOnly) el.dataset.iconOnly = '';
  const title = o.title ?? (iconOnly ? o.label : undefined);
  if (title) el.title = title;
  if (o.pressed !== undefined) el.setAttribute('aria-pressed', String(o.pressed));
  const text = h('span', iconOnly ? 'ui-btn-label ui-visually-hidden' : 'ui-btn-label', o.label);
  if (o.icon) el.append(icon(o.icon));
  el.append(text);
  const ac = new AbortController();
  el.addEventListener('click', () => o.onClick(), { signal: ac.signal });
  return {
    el,
    set: (label) => { text.textContent = label; },
    destroy: () => { ac.abort(); el.remove(); },
  };
}
