/** Ties a generator panel's controls to its state: refresh on demand, and a reset button per setting. */
import { section, type UiControl } from '../ui';
import { h, icon } from '../ui/dom';

const RESET_ICON = '<svg viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2.2 6a3.8 3.8 0 1 0 1.2-2.8"/><path d="M2 1.6v2h2"/></svg>';

/** A section with an icon (SVG markup) before its title. */
export function iconSection(svg: string, title: string, children: HTMLElement[]): UiControl<boolean> {
  const s = section({ title, children });
  const head = h('span', 'tool-head');
  head.append(icon(svg), h('span', undefined, title));
  s.el.querySelector('summary')!.replaceChildren(head);
  return s;
}

/** `afterReset` runs once a reset button has written its default: show the new values and redraw. */
export function createBinder(afterReset: () => void) {
  const refreshers: (() => void)[] = [];
  /** Each setting's check: is it off its default (then its reset button shows). */
  const marks: (() => void)[] = [];
  /**
   * Ties a control to the state. With `write`, the setting's name gets a small reset button, shown
   * while the row is hovered or focused and only when the value is not `def`.
   */
  const bind = <V>(c: UiControl<V>, read: () => V, def?: V, write?: (v: V) => void): HTMLElement => {
    refreshers.push(() => c.set(read()));
    const label = c.el.querySelector<HTMLElement>('.ui-label');
    if (label && write && def !== undefined) {
      const same = JSON.stringify(def);
      const reset = h('button', 'tool-reset');
      reset.type = 'button';
      reset.title = 'Reset';
      reset.setAttribute('aria-label', `Reset ${label.textContent}`);
      reset.append(icon(RESET_ICON));
      reset.addEventListener('click', () => {
        write(JSON.parse(same) as V);
        afterReset();
        // The button is gone now: keep the keyboard in the row.
        c.el.querySelector<HTMLElement>('input, button:not(.tool-reset)')?.focus();
      });
      // A label that sits alone above its control gets a row of its own to share with the button.
      if (label.parentElement === c.el && c.el.classList.contains('ui-field')) {
        const name = h('div', 'tool-name');
        label.replaceWith(name);
        name.append(label);
      }
      label.after(reset);
      c.el.classList.add('tool-set');
      marks.push(() => { reset.hidden = JSON.stringify(read()) === same; });
    }
    return c.el;
  };
  return {
    bind,
    /** Shows the state's current values in every control. */
    refresh: () => { for (const r of refreshers) r(); },
    /** Shows or hides each reset button. */
    mark: () => { for (const m of marks) m(); },
  };
}
