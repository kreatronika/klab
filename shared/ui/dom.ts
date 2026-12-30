/** Shared plumbing for the K-lab UI kit: the component contract, element creation and unique ids. */

/** Every component: its root element, a setter that never emits, and teardown. */
export interface UiControl<V> {
  el: HTMLElement;
  /** Shows `value` without calling the component's own callback. */
  set(value: V): void;
  /** Removes the element and its listeners. */
  destroy(): void;
}

let next = 0;
/** A page-unique id for tying labels to controls. */
export const uid = (prefix: string) => `ui-${prefix}-${++next}`;

/** `document.createElement` with a class name and optional text. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

/** How things move in the kit (`--ui-move`, `--ui-ease`); null when motion is reduced, or cannot be animated here. */
export function moving(el: Element): KeyframeAnimationOptions | null {
  if (typeof el.animate !== 'function') return null;
  const css = getComputedStyle(el);
  const duration = parseFloat(css.getPropertyValue('--ui-move')) || 0;
  return duration ? { duration, easing: css.getPropertyValue('--ui-ease').trim() || 'ease' } : null;
}

/**
 * Shows or hides `el` (`hidden`). Where things may move, what lies below slides to its new place and
 * a shown element fades in; a hidden one goes at once. Nothing happens when it is already so, so it
 * can be called on every refresh.
 */
export function reveal(el: HTMLElement, shown: boolean): void {
  if (el.hidden === !shown) return;
  const how = el.isConnected ? moving(el) : null;
  const boxes: HTMLElement[] = [];
  if (how) for (let at = el.parentElement; at; at = at.parentElement) boxes.push(at);
  const before = boxes.map((b) => b.getBoundingClientRect().height);
  el.hidden = !shown;
  if (!how) return;
  // A box that grew or shrank by this much moved what comes after it, and after `el` inside the
  // first one: those start where they were. (A scroller keeps its height, and the walk ends there.)
  const slide = (after: Element, by: number) => {
    for (let next = after.nextElementSibling; next; next = next.nextElementSibling) {
      next.animate([{ transform: `translateY(${-by}px)` }, { transform: 'none' }], { ...how, composite: 'add' });
    }
  };
  for (let i = 0; i < boxes.length; i++) {
    const by = boxes[i].getBoundingClientRect().height - before[i];
    if (Math.abs(by) < 0.5) break;
    if (!i) slide(el, by);
    slide(boxes[i], by);
  }
  if (shown) el.animate([{ opacity: 0 }, { opacity: 0, offset: 0.3 }, { opacity: 1 }], how);
}

/** An `aria-hidden` icon slot. `svg` is author-supplied markup (a constant), never user input. */
export function icon(svg: string): HTMLSpanElement {
  const el = h('span', 'ui-icon');
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = svg;
  return el;
}
