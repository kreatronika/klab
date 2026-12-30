import { h } from './dom';

export interface ConfirmOptions {
  title: string;
  message: string;
  /** The confirming button's label. */
  confirm: string;
  /** The cancelling button's label. */
  cancel?: string;
}

/**
 * A short "are you sure" question; focus starts on Cancel. Without `showModal` (very old browsers)
 * it falls back to `window.confirm`.
 */
export function confirmDialog(o: ConfirmOptions): Promise<boolean> {
  if (typeof HTMLDialogElement === 'undefined' || !HTMLDialogElement.prototype.showModal) return Promise.resolve(window.confirm(`${o.title}\n\n${o.message}`));
  return modal({ ...o, content: [h('p', 'ui-dialog-message', o.message)] }).answer;
}

export interface ModalOptions {
  title: string;
  content: HTMLElement[];
  confirm: string;
  cancel?: string;
  /** For content that needs room. */
  wide?: boolean;
  /** Focused first; Cancel without it. */
  focus?: HTMLElement;
}
export interface Modal {
  /** The confirming button, for a form that is not ready yet. */
  ok: HTMLButtonElement;
  answer: Promise<boolean>;
}

/**
 * A modal `<dialog>` with any content: a floating card over a dimmed page, no blur. `answer` is true
 * on the confirming button (or Enter in a text field), false on Cancel, Escape or a click on the
 * dimmed page. Focus returns to where it was.
 */
export function modal(o: ModalOptions): Modal {
  const dialog = h('dialog', 'ui-dialog ui-panel') as HTMLDialogElement;
  if (o.wide) dialog.dataset.wide = '';

  const titleId = `ui-dialog-title-${Math.random().toString(36).slice(2, 8)}`;
  const title = h('h2', 'ui-dialog-title', o.title);
  title.id = titleId;
  const cancel = h('button', 'ui-btn', o.cancel ?? 'Cancel') as HTMLButtonElement;
  cancel.type = 'button';
  cancel.dataset.variant = 'outline';
  const ok = h('button', 'ui-btn', o.confirm) as HTMLButtonElement;
  ok.type = 'button';
  ok.dataset.variant = 'solid';
  const actions = h('div', 'ui-dialog-actions');
  actions.append(cancel, ok);
  dialog.append(title, ...o.content, actions);
  dialog.setAttribute('aria-labelledby', titleId);
  // Presses inside stay here (pages may listen on the window, e.g. a draggable scene below).
  for (const type of ['pointerdown', 'pointermove', 'click'] as const) dialog.addEventListener(type, (e) => e.stopPropagation());
  document.body.append(dialog);

  const back = document.activeElement as HTMLElement | null;
  const answer = new Promise<boolean>((resolve) => {
    let answer = false;
    const close = (yes: boolean) => { answer = yes; dialog.close(); };
    ok.addEventListener('click', () => close(true));
    cancel.addEventListener('click', () => close(false));
    dialog.addEventListener('keydown', (e) => {
      // The page's own shortcuts stay out of it.
      e.stopPropagation();
      if (e.key === 'Enter' && e.target instanceof HTMLInputElement && !ok.disabled) { e.preventDefault(); close(true); }
    });
    // A click on the dimmed page (the dialog's own box outside the card's content) cancels.
    dialog.addEventListener('click', (e) => {
      const r = dialog.getBoundingClientRect();
      const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      if (e.target === dialog && !inside) close(false);
    });
    // Escape closes the dialog itself (answer stays false).
    dialog.addEventListener('close', () => {
      dialog.remove();
      back?.focus?.();
      resolve(answer);
    }, { once: true });
    dialog.showModal();
    (o.focus ?? cancel).focus();
  });
  return { ok, answer };
}
