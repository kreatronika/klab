// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { button, colorField, dropzone, reveal, section, segmented, slider, textField, toast, toggle } from '../shared/ui';

afterEach(() => { document.body.innerHTML = ''; });

const mount = <T extends { el: HTMLElement }>(c: T) => { document.body.append(c.el); return c; };
/** The text of the element that labels `control`: `<label for>` or `aria-labelledby`. */
const labelOf = (control: Element) => {
  const by = control.getAttribute('aria-labelledby');
  if (by) return document.getElementById(by)?.textContent ?? '';
  return document.querySelector(`label[for="${control.id}"]`)?.textContent ?? '';
};

describe('slider', () => {
  it('emits numbers', () => {
    const onChange = vi.fn();
    const s = mount(slider({ label: 'Size', min: 0, max: 1, step: 0.1, value: 0.2, format: (v) => `${Math.round(v * 100)}%`, onChange }));
    const input = s.el.querySelector<HTMLInputElement>('input[type="range"]')!;
    expect(labelOf(input)).toContain('Size');
    input.value = '0.5';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(onChange).toHaveBeenCalledWith(0.5);
    expect(typeof onChange.mock.calls[0][0]).toBe('number');
    expect(s.el.querySelector('output')!.textContent).toBe('50%');
  });

  it('set() moves the input and the value label without emitting', () => {
    const onChange = vi.fn();
    const s = mount(slider({ label: 'Size', min: 0, max: 10, step: 1, value: 2, onChange }));
    s.set(7);
    expect(s.el.querySelector<HTMLInputElement>('input')!.value).toBe('7');
    expect(s.el.querySelector('output')!.textContent).toBe('7');
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('segmented', () => {
  it('shows icons alone, with the words as names and tooltips', () => {
    const s = mount(segmented({ label: 'Tool', iconOnly: true, options: [{ value: 'a', label: 'Select', icon: '<svg></svg>', title: 'Select (V)' }, { value: 'b', label: 'Rect', icon: '<svg></svg>' }], value: 'a', onChange: () => {} }));
    const [a, b] = [...s.el.querySelectorAll<HTMLElement>('[role=radio]')];
    expect([a.title, b.title]).toEqual(['Select (V)', 'Rect']);
    expect(a.textContent).toBe('Select');
    expect(a.querySelector('.ui-visually-hidden')).not.toBeNull();
    expect(s.el.querySelector('.ui-label')!.classList.contains('ui-visually-hidden')).toBe(true);
  });

  it('shows pictures without words, and one name beside the label: the chosen one, or the one pointed at', () => {
    const s = mount(segmented({ label: 'Type', pictures: true, options: [{ value: 'a', label: 'Chamfer', icon: '<svg></svg>', title: 'Cut straight' }, { value: 'b', label: 'Round', icon: '<svg></svg>' }], value: 'a', onChange: () => {} }));
    const [a, b] = [...s.el.querySelectorAll<HTMLElement>('[role=radio]')];
    const name = s.el.querySelector('.ui-value')!;
    expect([a.title, b.title]).toEqual(['Chamfer: Cut straight', 'Round']);
    expect(a.querySelector('.ui-visually-hidden')!.textContent).toBe('Chamfer');
    expect(s.el.querySelector('.ui-label')!.classList.contains('ui-visually-hidden')).toBe(false);
    expect(name.textContent).toBe('Chamfer');
    b.dispatchEvent(new Event('pointerover', { bubbles: true }));
    expect(name.textContent).toBe('Round');
    b.parentElement!.dispatchEvent(new Event('pointerleave'));
    expect(name.textContent).toBe('Chamfer');
    b.click();
    expect(name.textContent).toBe('Round');
    s.set('none' as never);
    expect(name.textContent).toBe('');
  });

  const opts = [{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Beta' }, { value: 'c', label: 'Gamma' }] as const;

  it('arrow keys move the choice', () => {
    const onChange = vi.fn();
    const s = mount(segmented({ label: 'Mode', options: [...opts], value: 'a', onChange }));
    const group = s.el.querySelector('[role="radiogroup"]')!;
    expect(labelOf(group)).toBe('Mode');
    const radios = [...s.el.querySelectorAll<HTMLElement>('[role="radio"]')];
    expect(radios).toHaveLength(3);
    expect(radios.map((r) => r.getAttribute('aria-checked'))).toEqual(['true', 'false', 'false']);
    expect(radios.map((r) => r.tabIndex)).toEqual([0, -1, -1]);

    radios[0].focus();
    radios[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(onChange).toHaveBeenCalledWith('b');
    expect(radios.map((r) => r.getAttribute('aria-checked'))).toEqual(['false', 'true', 'false']);
    expect(document.activeElement).toBe(radios[1]);

    radios[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    radios[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(onChange).toHaveBeenLastCalledWith('c'); // wraps
  });

  it('click selects; set() does not emit', () => {
    const onChange = vi.fn();
    const s = mount(segmented({ label: 'Mode', options: [...opts], value: 'a', onChange }));
    const radios = [...s.el.querySelectorAll<HTMLElement>('[role="radio"]')];
    radios[2].click();
    expect(onChange).toHaveBeenCalledWith('c');
    s.set('b');
    expect(radios[1].getAttribute('aria-checked')).toBe('true');
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});

describe('toggle', () => {
  it('click flips aria-checked and emits', () => {
    const onChange = vi.fn();
    const t = mount(toggle({ label: 'Dots', value: false, onChange }));
    const sw = t.el.querySelector<HTMLElement>('[role="switch"]')!;
    expect(labelOf(sw)).toBe('Dots');
    expect(sw.getAttribute('aria-checked')).toBe('false');
    sw.click();
    expect(sw.getAttribute('aria-checked')).toBe('true');
    expect(onChange).toHaveBeenCalledWith(true);
  });
});

describe('dropzone', () => {
  it('a drop with a file calls onFile', () => {
    const onFile = vi.fn();
    const d = mount(dropzone({ label: 'Your SVG', hint: 'Drop or choose a file', accept: '.svg', onFile }));
    const input = d.el.querySelector<HTMLInputElement>('input[type="file"]')!;
    expect(input.accept).toBe('.svg');
    expect(labelOf(input)).toContain('Your SVG');
    const file = new File(['<svg/>'], 'a.svg', { type: 'image/svg+xml' });
    const drop = new Event('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(drop, 'dataTransfer', { value: { files: [file] } });
    d.el.querySelector('.ui-drop')!.dispatchEvent(drop);
    expect(onFile).toHaveBeenCalledWith(file);
    expect(drop.defaultPrevented).toBe(true);
  });

  it('error shows a message with role="alert"; set() changes it', () => {
    const d = mount(dropzone({ label: 'Your SVG', hint: 'h', accept: '.svg', onFile: () => {}, error: 'Not an SVG' }));
    expect(d.el.querySelector('[role="alert"]')!.textContent).toBe('Not an SVG');
    d.set(undefined);
    expect(d.el.querySelector('[role="alert"]')).toBeNull();
    d.set('Too large');
    expect(d.el.querySelector('[role="alert"]')!.textContent).toBe('Too large');
  });
});

describe('section', () => {
  it('open: false renders <details> without open', () => {
    const s = section({ title: 'Light', open: false, children: [document.createElement('p')] });
    expect(s.el.tagName).toBe('DETAILS');
    expect(s.el.hasAttribute('open')).toBe(false);
    expect(s.el.querySelector('summary')!.textContent).toBe('Light');
    expect(s.el.querySelector('p')).not.toBeNull();
  });

  it('is open by default', () => {
    expect(section({ title: 'Light', children: [] }).el.hasAttribute('open')).toBe(true);
  });
});

describe('toast', () => {
  it('two calls reuse one aria-live="polite" region', () => {
    toast('Link copied');
    toast('Could not read the file', 'error');
    const regions = document.querySelectorAll('[aria-live]');
    expect(regions).toHaveLength(1);
    expect(regions[0].getAttribute('aria-live')).toBe('polite');
    expect(regions[0].textContent).toContain('Could not read the file');
    expect(regions[0].textContent).not.toContain('Link copied');
  });
});

describe('text and colour fields, button', () => {
  it('textField emits and keeps maxLength', () => {
    const onChange = vi.fn();
    const t = mount(textField({ label: 'Text', value: 'K', maxLength: 24, placeholder: 'Type', onChange }));
    const input = t.el.querySelector<HTMLInputElement>('input')!;
    expect(labelOf(input)).toContain('Text');
    expect(input.maxLength).toBe(24);
    input.value = 'Kre';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(onChange).toHaveBeenCalledWith('Kre');
  });

  it('colorField emits the hex', () => {
    const onChange = vi.fn();
    const c = mount(colorField({ label: 'Sheet', value: '#f0f0f0', onChange }));
    const input = c.el.querySelector<HTMLInputElement>('input[type="color"]')!;
    expect(labelOf(input)).toContain('Sheet');
    input.value = '#112233';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(onChange).toHaveBeenCalledWith('#112233');
  });

  it('button clicks; destroy() removes it and its listeners', () => {
    const onClick = vi.fn();
    const b = mount(button({ label: 'Share', variant: 'solid', onClick }));
    expect(b.el.tagName).toBe('BUTTON');
    expect((b.el as HTMLButtonElement).type).toBe('button');
    b.el.click();
    expect(onClick).toHaveBeenCalledTimes(1);
    b.destroy();
    expect(b.el.isConnected).toBe(false);
    b.el.click();
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe('reveal', () => {
  it('sets hidden either way, off the page too', () => {
    const el = document.createElement('div');
    reveal(el, false);
    expect(el.hidden).toBe(true);
    reveal(el, true);
    expect(el.hidden).toBe(false);
  });
  it('fades a shown element in where things may move, and does nothing when it is already so', () => {
    const el = document.createElement('div');
    el.hidden = true;
    document.body.append(el);
    el.style.setProperty('--ui-move', '200ms');
    const animate = vi.fn();
    el.animate = animate as unknown as typeof el.animate;
    reveal(el, true);
    expect(el.hidden).toBe(false);
    expect(animate).toHaveBeenCalledTimes(1);
    reveal(el, true);
    expect(animate).toHaveBeenCalledTimes(1);
    reveal(el, false);
    expect(el.hidden).toBe(true);
    expect(animate).toHaveBeenCalledTimes(1);
    el.remove();
  });
});
