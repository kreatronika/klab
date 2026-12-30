/** The copyright line, last in a tool's panel. */
import { h } from '../ui/dom';

export function copyright(): HTMLElement {
  const el = h('p', 'tool-copyright');
  el.textContent = `© ${new Date().getFullYear()} Kreatronika. MIT license.`;
  return el;
}
