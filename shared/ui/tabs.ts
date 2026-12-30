import { h, icon, moving, uid, type UiControl } from './dom';

export interface TabsOptions<T extends string> {
  /** What the tabs are of: the list's accessible name. */
  label: string;
  tabs: { value: T; label: string; icon: string; children: HTMLElement[] }[];
  value: T;
  onChange?: (v: T) => void;
}

/**
 * Tabs drawn as icons; the open one is wide and shows its name, the others have it as a tooltip.
 * `el` is the row of tabs and `body` holds the panels, apart from it so that they can scroll under a
 * row that stays. Arrows, Home and End move and open. `set(v)` opens a tab without a call back.
 */
export function tabs<T extends string>(o: TabsOptions<T>): UiControl<T> & { body: HTMLElement } {
  const el = h('div', 'ui-tabs');
  el.setAttribute('role', 'tablist');
  el.setAttribute('aria-label', o.label);
  const body = h('div', 'ui-tabs-body');
  const all = o.tabs.map((t) => {
    const tab = h('button', 'ui-tab');
    tab.type = 'button';
    tab.id = uid('tab');
    tab.setAttribute('role', 'tab');
    tab.append(icon(t.icon), h('span', 'ui-tab-label', t.label));
    const panel = h('div', 'ui-tab-panel');
    panel.id = uid('tabpanel');
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', tab.id);
    panel.append(...t.children);
    tab.setAttribute('aria-controls', panel.id);
    return { tab, panel, value: t.value, label: t.label };
  });
  // The ink under the open tab: it slides from one to the next (ui.css).
  const pill = h('i', 'ui-tab-pill');
  pill.setAttribute('aria-hidden', 'true');
  el.style.setProperty('--n', String(all.length));
  el.append(pill, ...all.map((t) => t.tab));
  body.append(...all.map((t) => t.panel));

  let current = o.value;
  const at = (v: T) => all.findIndex((t) => t.value === v);
  /** The panel comes in from its tab's side, and the body grows or shrinks to it. */
  const show = (v: T, still = false) => {
    const side = Math.sign(at(v) - at(current));
    const how = !still && side ? moving(body) : null;
    const from = how ? body.offsetHeight : 0;
    current = v;
    el.style.setProperty('--at', String(at(v)));
    for (const t of all) {
      const on = t.value === v;
      t.tab.setAttribute('aria-selected', String(on));
      t.tab.tabIndex = on ? 0 : -1;
      t.tab.title = on ? '' : t.label;
      t.panel.hidden = !on;
    }
    if (!how || !from) return;
    body.animate([{ height: `${from}px`, overflow: 'clip' }, { height: `${body.offsetHeight}px`, overflow: 'clip' }], how);
    all[at(v)].panel.animate([{ opacity: 0, transform: `translateX(${side * 10}px)` }, { opacity: 1, transform: 'none' }], how);
  };
  const open = (i: number) => {
    if (all[i].value === current) return;
    show(all[i].value);
    o.onChange?.(all[i].value);
  };
  show(o.value, true);

  const ac = new AbortController();
  const indexOf = (e: Event) => all.findIndex((t) => t.tab.contains(e.target as Node));
  el.addEventListener('click', (e) => { const i = indexOf(e); if (i >= 0) open(i); }, { signal: ac.signal });
  el.addEventListener('keydown', (e) => {
    const at = indexOf(e);
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: all.length - 1 }[e.key];
    if (at < 0 || to === undefined) return;
    e.preventDefault();
    const i = (to + all.length) % all.length;
    all[i].tab.focus();
    open(i);
  }, { signal: ac.signal });

  return { el, body, set: (v) => show(v), destroy: () => { ac.abort(); el.remove(); body.remove(); } };
}
