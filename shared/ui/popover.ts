import { button } from './button';
import { h, uid, type UiControl } from './dom';

export interface PopoverOptions {
  /** The trigger's text, and the panel's accessible name. */
  label: string;
  /** The trigger's icon (inline SVG, author constant). */
  icon?: string;
  /** The trigger shows its icon alone. */
  iconOnly?: boolean;
  variant?: 'solid' | 'ghost' | 'outline';
  /** What the panel holds. */
  children: HTMLElement[];
  /** Where the panel opens from the trigger: above it (a bar at the foot of the screen) or below. */
  side?: 'top' | 'bottom';
  /** Which edges line up: the trigger's and the panel's start (left) or end (right). */
  align?: 'start' | 'end';
  /** Called when the panel has opened or closed. */
  onToggle?: (open: boolean) => void;
}

/**
 * A button that opens a floating panel (`.ui-panel`) beside it: the Popover API (light dismiss,
 * Escape, the top layer), placed against the trigger and kept inside the window. Without the API the
 * panel opens in place and an outside press or Escape closes it. `el` is a wrapper holding the
 * trigger and the panel; `set(open)` opens or closes it.
 */
export function popover(o: PopoverOptions): UiControl<boolean> & { trigger: HTMLButtonElement; panel: HTMLElement } {
  const el = h('div', 'ui-popover');
  const panel = h('div', 'ui-panel ui-popover-panel');
  panel.id = uid('popover');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', o.label);
  panel.append(...o.children);
  const native = typeof HTMLElement.prototype.showPopover === 'function';
  if (native) panel.popover = 'auto';

  const ac = new AbortController();
  const signal = ac.signal;
  const isOpen = () => (native ? panel.matches(':popover-open') : panel.classList.contains('is-open'));
  const trigger = button({ label: o.label, icon: o.icon, iconOnly: o.iconOnly, variant: o.variant, onClick: () => { if (!native) set(!isOpen()); } }).el as HTMLButtonElement;
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.setAttribute('aria-controls', panel.id);
  trigger.setAttribute('aria-expanded', 'false');
  // With the API the trigger is the panel's invoker: the browser toggles it, and a press on the
  // trigger while open closes it instead of light-dismissing and reopening.
  if (native) trigger.popoverTargetElement = panel;
  el.append(trigger, panel);

  const GAP = 8;
  const MARGIN = 8;
  /** Puts the panel against the trigger, inside the window. */
  const place = () => {
    const t = trigger.getBoundingClientRect();
    const w = panel.offsetWidth;
    const ph = panel.offsetHeight;
    const vw = document.documentElement.clientWidth;
    const vh = document.documentElement.clientHeight;
    let left = o.align === 'end' ? t.right - w : t.left;
    left = Math.min(Math.max(MARGIN, left), vw - w - MARGIN);
    let top = (o.side ?? 'bottom') === 'top' ? t.top - GAP - ph : t.bottom + GAP;
    if (top < MARGIN) top = t.bottom + GAP;
    if (top + ph > vh - MARGIN) top = Math.max(MARGIN, t.top - GAP - ph);
    // It grows out of its trigger.
    panel.style.transformOrigin = `${Math.min(w, Math.max(0, t.left + t.width / 2 - left))}px ${top < t.top ? '100%' : '0'}`;
    panel.style.setProperty('--from', top < t.top ? '6px' : '-6px');
    panel.style.left = `${left}px`;
    panel.style.top = `${top}px`;
  };
  const opened = (open: boolean) => {
    trigger.setAttribute('aria-expanded', String(open));
    if (open) place();
    o.onToggle?.(open);
  };

  function set(open: boolean) {
    if (open === isOpen()) return;
    if (native) {
      if (open) panel.showPopover(); else panel.hidePopover();
    } else {
      panel.classList.toggle('is-open', open);
      opened(open);
    }
  }

  if (native) {
    panel.addEventListener('toggle', (e) => opened((e as ToggleEvent).newState === 'open'), { signal });
  } else {
    document.addEventListener('pointerdown', (e) => { if (isOpen() && !el.contains(e.target as Node)) set(false); }, { signal });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen()) { set(false); trigger.focus(); } }, { signal });
  }
  window.addEventListener('resize', () => { if (isOpen()) place(); }, { signal });

  return {
    el, trigger, panel,
    set,
    destroy: () => { ac.abort(); el.remove(); },
  };
}
