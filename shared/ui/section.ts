import { h, type UiControl } from './dom';

export interface SectionOptions {
  title: string;
  /** Open by default. */
  open?: boolean;
  children: HTMLElement[];
}

/** A collapsible group of controls on `<details>`; `set(open)` opens or closes it. */
export function section(o: SectionOptions): UiControl<boolean> {
  const el = h('details', 'ui-section');
  el.open = o.open ?? true;
  const body = h('div', 'ui-section-body');
  body.append(...o.children);
  el.append(h('summary', 'ui-section-title', o.title), body);
  return { el, set: (open) => { el.open = open; }, destroy: () => el.remove() };
}
