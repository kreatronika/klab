// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { menu, tabs } from '../shared/ui';

afterEach(() => { document.body.innerHTML = ''; });
const p = (text: string) => Object.assign(document.createElement('p'), { textContent: text });
const key = (el: Element, k: string) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));

describe('tabs', () => {
  const make = () => {
    const onChange = vi.fn();
    const t = tabs<'word' | 'letter' | 'view'>({ label: 'Settings', value: 'word', onChange, tabs: [
      { value: 'word', label: 'Word', icon: '<svg></svg>', children: [p('one')] },
      { value: 'letter', label: 'Letter', icon: '<svg></svg>', children: [p('two')] },
      { value: 'view', label: 'View', icon: '<svg></svg>', children: [p('three')] },
    ] });
    document.body.append(t.el, t.body);
    const all = [...t.el.querySelectorAll<HTMLButtonElement>('[role=tab]')];
    const seen = () => [...t.body.querySelectorAll<HTMLElement>('[role=tabpanel]')].filter((e) => !e.hidden).map((e) => e.textContent);
    return { t, onChange, all, seen };
  };
  it('shows one panel, tied to its tab, and names every tab', () => {
    const { all, seen, t } = make();
    expect(seen()).toEqual(['one']);
    expect(all.map((b) => b.textContent)).toEqual(['Word', 'Letter', 'View']);
    expect(all.map((b) => b.tabIndex)).toEqual([0, -1, -1]);
    expect(t.body.querySelector(`#${all[0].getAttribute('aria-controls')}`)!.getAttribute('aria-labelledby')).toBe(all[0].id);
  });
  it('opens on a click and with the arrows, once each', () => {
    const { all, seen, onChange } = make();
    all[1].click(); all[1].click();
    expect(seen()).toEqual(['two']);
    key(all[1], 'ArrowRight'); key(all[2], 'ArrowRight');
    expect(document.activeElement).toBe(all[0]);
    key(all[0], 'End');
    expect(onChange.mock.calls.map((c) => c[0])).toEqual(['letter', 'view', 'word', 'view']);
    expect(seen()).toEqual(['three']);
  });
  it('is set without a call back', () => {
    const { t, seen, onChange } = make();
    t.set('view');
    expect(seen()).toEqual(['three']);
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('menu', () => {
  const make = () => {
    const [open, save] = [vi.fn(), vi.fn()];
    const m = menu({ label: 'Project', items: [{ label: 'Open…', onSelect: open }, 'line', { label: 'Save', onSelect: save }], head: [p('head')] });
    document.body.append(m.el);
    return { m, open, save, isOpen: () => m.trigger.getAttribute('aria-expanded') === 'true' };
  };
  it('opens on its button, runs an item and closes', () => {
    const { m, open, isOpen } = make();
    m.trigger.click();
    expect(isOpen()).toBe(true);
    m.items[0].click();
    expect(open).toHaveBeenCalledTimes(1);
    expect(isOpen()).toBe(false);
  });
  it('is walked with the arrows, past what is switched off', () => {
    const { m } = make();
    m.trigger.click();
    expect(document.activeElement).toBe(m.items[0]);
    key(m.items[0], 'ArrowDown');
    expect(document.activeElement).toBe(m.items[1]);
    key(m.items[1], 'ArrowDown');
    expect(document.activeElement).toBe(m.items[0]);
    m.items[1].disabled = true;
    key(m.items[0], 'ArrowUp');
    expect(document.activeElement).toBe(m.items[0]);
  });
  it('opens with the down arrow, and shows another name on its button', () => {
    const { m, isOpen } = make();
    key(m.trigger, 'ArrowDown');
    expect(isOpen()).toBe(true);
    m.set('Kuna');
    expect(m.trigger.textContent).toBe('Kuna');
  });
});
