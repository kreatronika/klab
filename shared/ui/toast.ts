import { h } from './dom';

const SHOW_MS = 4000;
let timer: ReturnType<typeof setTimeout> | undefined;

/** The page's one live region, created on first use (and again if the page dropped it). */
function region(): HTMLElement {
  const found = document.querySelector<HTMLElement>('.ui-toast');
  if (found) return found;
  const el = h('div', 'ui-toast');
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');
  document.body.append(el);
  return el;
}

/** A short, transient message; the latest replaces the previous one. */
export function toast(message: string, tone: 'info' | 'error' = 'info'): void {
  const el = region();
  el.dataset.tone = tone;
  el.textContent = message;
  el.dataset.visible = '';
  clearTimeout(timer);
  timer = setTimeout(() => { delete el.dataset.visible; }, SHOW_MS);
}
