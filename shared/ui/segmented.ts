import { h, icon, moving, uid, type UiControl } from './dom';

export interface SegmentedOptions<T extends string> {
  label: string;
  options: { value: T; label: string; icon?: string; title?: string }[];
  /** Shows the icons alone (a toolbar): the words stay as accessible names and tooltips. Needs icons. */
  iconOnly?: boolean;
  /** Shows the icons alone under the label, with one name beside it: the chosen one, or the one pointed at. Needs icons. */
  pictures?: boolean;
  value: T;
  onChange: (v: T) => void;
}

const STEP: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/** One-of-many choice: a radiogroup with a roving tab stop; arrows move and select, wrapping. */
export function segmented<T extends string>(o: SegmentedOptions<T>): UiControl<T> {
  const el = h('div', 'ui-field');
  const labelId = uid('seg');
  const label = h('span', o.iconOnly ? 'ui-label ui-visually-hidden' : 'ui-label', o.label);
  label.id = labelId;
  const name = h('span', 'ui-value');
  name.setAttribute('aria-hidden', 'true'); // the radios say it
  const bare = o.iconOnly || o.pictures;
  const group = h('div', 'ui-seg');
  group.setAttribute('role', 'radiogroup');
  group.setAttribute('aria-labelledby', labelId);
  const radios = o.options.map((opt) => {
    const r = h('button', 'ui-seg-item');
    r.type = 'button';
    r.setAttribute('role', 'radio');
    r.dataset.value = opt.value;
    if (opt.icon) r.append(icon(opt.icon));
    const title = o.pictures && opt.title ? `${opt.label}: ${opt.title}` : opt.title ?? (bare ? opt.label : undefined);
    if (title) r.title = title;
    r.append(h('span', bare ? 'ui-visually-hidden' : undefined, opt.label));
    return r;
  });
  group.append(...radios);
  if (o.pictures) {
    const head = h('div', 'ui-field-head');
    head.append(label, name);
    el.append(head, group);
  } else el.append(label, group);

  let current = o.value;
  /** The ink slides from the option that was chosen to the one that is. */
  const slide = (from: HTMLElement | undefined, to: HTMLElement | undefined) => {
    const how = from && to && from !== to ? moving(group) : null;
    const [a, b] = how ? [from!.getBoundingClientRect(), to!.getBoundingClientRect()] : [];
    if (!how || !a?.width || !b?.width) return;
    to!.animate([{ transform: `translate(${a.left - b.left}px, ${a.top - b.top}px)`, width: `${a.width}px`, height: `${a.height}px` }, { transform: 'none', width: `${b.width}px`, height: `${b.height}px` }], { ...how, pseudoElement: '::before' });
  };
  const tell = (v: string | undefined) => { name.textContent = o.options.find((opt) => opt.value === v)?.label ?? ''; };
  const show = (v: T) => {
    const was = radios.find((r) => r.getAttribute('aria-checked') === 'true');
    current = v;
    tell(v);
    slide(was, radios[o.options.findIndex((opt) => opt.value === v)]);
    radios.forEach((r, i) => {
      const on = o.options[i].value === v;
      r.setAttribute('aria-checked', String(on));
      r.tabIndex = on ? 0 : -1;
    });
    // A value that is none of the options shows none, and stays in reach of the keyboard.
    if (!o.options.some((opt) => opt.value === v)) radios[0].tabIndex = 0;
  };
  const choose = (i: number, focus: boolean) => {
    if (focus) radios[i].focus();
    const v = o.options[i].value;
    if (v === current) return;
    show(v);
    o.onChange(v);
  };
  show(o.value);

  const indexOf = (t: EventTarget | null) => radios.indexOf((t as Element).closest<HTMLButtonElement>('.ui-seg-item')!);
  const ac = new AbortController();
  group.addEventListener('click', (e) => {
    const i = indexOf(e.target);
    if (i >= 0) choose(i, false);
  }, { signal: ac.signal });
  if (o.pictures) {
    group.addEventListener('pointerover', (e) => tell((e.target as Element).closest<HTMLElement>('.ui-seg-item')?.dataset.value ?? current), { signal: ac.signal });
    group.addEventListener('pointerleave', () => tell(current), { signal: ac.signal });
  }
  group.addEventListener('keydown', (e) => {
    const n = radios.length;
    const at = indexOf(e.target);
    if (at < 0) return;
    let i: number | undefined;
    if (e.key in STEP) i = (at + STEP[e.key] + n) % n;
    else if (e.key === 'Home') i = 0;
    else if (e.key === 'End') i = n - 1;
    if (i === undefined) return;
    e.preventDefault();
    choose(i, true);
  }, { signal: ac.signal });

  return { el, set: show, destroy: () => { ac.abort(); el.remove(); } };
}
