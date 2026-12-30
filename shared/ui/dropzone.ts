import { h, uid, type UiControl } from './dom';

export interface DropzoneOptions {
  label: string;
  hint: string;
  /** The file input's `accept`; the caller still validates what arrives. */
  accept: string;
  onFile: (f: File) => void;
  error?: string;
}

/**
 * A file drop target that is also the label of a visually hidden file input, so a click, or
 * Enter/Space on the focused input, opens the picker. `set(error)` shows or clears an error under it.
 */
export function dropzone(o: DropzoneOptions): UiControl<string | undefined> {
  const el = h('div', 'ui-field');
  const id = uid('drop');
  const zone = h('label', 'ui-drop');
  zone.htmlFor = id;
  zone.append(h('span', 'ui-drop-label', o.label), h('span', 'ui-drop-hint', o.hint));
  const input = h('input', 'ui-visually-hidden');
  input.type = 'file';
  input.id = id;
  input.accept = o.accept;
  el.append(input, zone);

  let error: HTMLParagraphElement | undefined;
  const show = (message: string | undefined) => {
    error?.remove();
    error = undefined;
    el.toggleAttribute('data-error', !!message);
    if (!message) { input.removeAttribute('aria-describedby'); return; }
    error = h('p', 'ui-error', message);
    error.id = `${id}-error`;
    error.setAttribute('role', 'alert');
    input.setAttribute('aria-describedby', error.id);
    el.append(error);
  };
  show(o.error);

  const ac = new AbortController();
  const opts = { signal: ac.signal };
  const over = (v: boolean) => zone.toggleAttribute('data-over', v);
  zone.addEventListener('dragover', (e) => { e.preventDefault(); over(true); }, opts);
  zone.addEventListener('dragleave', () => over(false), opts);
  zone.addEventListener('drop', (e) => {
    e.preventDefault();
    over(false);
    const f = e.dataTransfer?.files?.[0];
    if (f) o.onFile(f);
  }, opts);
  input.addEventListener('change', () => {
    const f = input.files?.[0];
    if (f) o.onFile(f);
    input.value = ''; // choosing the same file again still fires
  }, opts);
  return { el, set: show, destroy: () => { ac.abort(); el.remove(); } };
}
