import { h, icon, uid, type UiControl } from './dom';
import { ICONS } from './icons';
import { popover } from './popover';

export interface MenuItem {
  label: string;
  icon?: string;
  title?: string;
  onSelect: () => void;
}
export interface MenuOptions {
  /** What the menu is of: its accessible name, and the button's text until `set` changes it. */
  label: string;
  /** The button's icon. */
  icon?: string;
  /** The items, with 'line' between groups. */
  items: (MenuItem | 'line')[];
  /** Something above the items, e.g. a name to edit. */
  head?: HTMLElement[];
  /** Something under them, e.g. a note. */
  foot?: HTMLElement[];
}

/**
 * A button with a drop-down list of actions, on the kit's `popover`. Arrows, Home and End walk the
 * list; an action closes it. `set(text)` changes the button's text; `items` are the buttons in the
 * list, in order, to switch off with `disabled`.
 */
export function menu(o: MenuOptions): UiControl<string> & { trigger: HTMLButtonElement; items: HTMLButtonElement[]; close(): void } {
  const list = h('div', 'ui-menu-list');
  list.setAttribute('role', 'menu');
  list.setAttribute('aria-label', o.label);
  const ac = new AbortController();
  const on = { signal: ac.signal };
  const items: HTMLButtonElement[] = [];
  for (const item of o.items) {
    if (item === 'line') {
      const line = h('div', 'ui-menu-line');
      line.setAttribute('role', 'separator');
      list.append(line);
      continue;
    }
    const b = h('button', 'ui-menu-item');
    b.type = 'button';
    b.id = uid('menuitem');
    b.setAttribute('role', 'menuitem');
    b.tabIndex = -1;
    if (item.title) b.title = item.title;
    if (item.icon) b.append(icon(item.icon));
    b.append(h('span', undefined, item.label));
    b.addEventListener('click', () => { pop.set(false); item.onSelect(); }, on);
    items.push(b);
    list.append(b);
  }
  const live = () => items.filter((b) => !b.disabled);
  const pop = popover({
    label: o.label, icon: o.icon, variant: 'ghost', children: [...(o.head ?? []), list, ...(o.foot ?? [])],
    onToggle: (open) => { if (open) live()[0]?.focus(); },
  });
  pop.el.classList.add('ui-menu');
  pop.panel.classList.add('ui-menu-panel');
  pop.trigger.append(icon(ICONS.chevronDown));
  pop.trigger.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown') { e.preventDefault(); pop.set(true); } }, on);
  list.addEventListener('keydown', (e) => {
    const all = live();
    const at = all.indexOf(e.target as HTMLButtonElement);
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: all.length - 1 }[e.key];
    if (at < 0 || to === undefined) return;
    e.preventDefault();
    all[(to + all.length) % all.length].focus();
  }, on);
  // One stop for Tab, on the way back from `head`; the arrows do the rest.
  if (items[0]) items[0].tabIndex = 0;
  const text = pop.trigger.querySelector<HTMLElement>('.ui-btn-label')!;
  return {
    el: pop.el, trigger: pop.trigger, items,
    set: (v) => { text.textContent = v; pop.trigger.setAttribute('aria-label', `${o.label}: ${v}`); },
    close: () => pop.set(false),
    destroy: () => { ac.abort(); pop.destroy(); },
  };
}
