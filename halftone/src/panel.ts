/** The control panel: Canvas, Grid, Shape, Effects, Gradient, Logo blend and Export. Controls write into the state and call `change`. */
import { button, colorField, dropzone, reveal, segmented, slider, toggle, type UiControl } from '../../shared/ui';
import { h } from '../../shared/ui/dom';
import { copyright } from '../../shared/tool/copyright';
import { createBinder, iconSection } from '../../shared/tool/binder';
import { curveEditor } from './curveEditor';
import { numberField } from '../../shared/tool/numberField';
import { defaultGlass, defaultLine, defaultShadow, defaultXform, defaults, type GridType, type ShapeType, type State } from './state';

export interface PanelHandlers {
  change(): void;
  logoFile(file: File): void;
  /** Back to the demo mark. */
  clearLogo(): void;
  exportSvg(): void;
  exportPng(): void;
  /** An exported SVG or PNG to take the settings from. */
  settingsFile(file: File): void;
  reset(): void;
}

export interface Panel {
  el: HTMLElement;
  /** Shows the state's current values. */
  refresh(): void;
  setStatus(text: string): void;
  setLogoError(message: string | undefined): void;
}

/** Section header icons, so a section is found at a glance. */
const ICONS: Record<string, string> = {
  canvas: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="2.5" width="11" height="11" rx="1"/></svg>',
  grid: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 6h11M2.5 10h11M6 2.5v11M10 2.5v11"/></svg>',
  shape: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2l5.2 3v6L8 14l-5.2-3V5z"/></svg>',
  effects: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2v3M8 11v3M2 8h3M11 8h3M4 4l1.8 1.8M10.2 10.2L12 12M12 4l-1.8 1.8M5.8 10.2L4 12"/></svg>',
  gradient: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="2.5" width="11" height="11" rx="1"/><path d="M2.5 13.5l11-11M6 13.5l7.5-7.500M10 13.500l3.5-3.5"/></svg>',
  logo: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="5.5"/><circle cx="8" cy="8" r="2"/></svg>',
  export: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.500v8M4.8 7.500L8 10.700l3.2-3.200M3 13.500h10"/></svg>',
};

export function createPanel(state: State, on: PanelHandlers): Panel {
  const { bind, refresh, mark } = createBinder(() => { refreshAll(); on.change(); });
  const initial = defaults();
  type Leaf<T> = Record<string, T>;
  /** `bind` for a leaf of the state, reset to the leaf's default. */
  const leafBind = <V>(c: UiControl<V>, group: keyof State, key: string) => {
    const leaf = () => state[group] as unknown as Leaf<V>;
    return bind(c, () => leaf()[key], (initial[group] as unknown as Leaf<V>)[key], (v) => { leaf()[key] = v; });
  };

  /** A slider on a numeric leaf of the state. */
  const num = <G extends keyof State>(group: G, key: keyof State[G], label: string, min: number, max: number, step: number, format: (v: number) => string) => {
    const leaf = () => state[group] as unknown as Record<string, number>;
    return leafBind(slider({ label, min, max, step, value: leaf()[key as string], format, onChange: (v) => { leaf()[key as string] = v; changed(); } }), group, key as string);
  };
  const flag = <G extends keyof State>(group: G, key: keyof State[G], label: string) => {
    const leaf = () => state[group] as unknown as Record<string, boolean>;
    return leafBind(toggle({ label, value: leaf()[key as string], onChange: (v) => { leaf()[key as string] = v; changed(); } }), group, key as string);
  };
  const color = <G extends keyof State>(group: G, key: keyof State[G], label: string) => {
    const leaf = () => state[group] as unknown as Record<string, string>;
    return leafBind(colorField({ label, value: leaf()[key as string], onChange: (v) => { leaf()[key as string] = v; changed(); } }), group, key as string);
  };
  const mm = (v: number) => `${v} ${state.canvas.unit}`;
  const times = (v: number) => `×${v.toFixed(2)}`;
  const unitTags: HTMLElement[] = [];
  /** A typed length on a numeric leaf, in the canvas unit. */
  const typed = <G extends keyof State>(group: G, key: keyof State[G], label: string, min: number, max: number, step: number) => {
    const leaf = () => state[group] as unknown as Record<string, number>;
    const c = numberField({ label, unit: state.canvas.unit, min, max, step, value: leaf()[key as string], onChange: (v) => { leaf()[key as string] = v; changed(); } });
    unitTags.push(c.el.querySelector<HTMLElement>('.ui-value')!);
    return leafBind(c, group, key as string);
  };
  const deg = (v: number) => `${v}°`;
  const pct = (v: number) => `${Math.round(v * 100)}%`;

  // Canvas
  const canvas = iconSection(ICONS.canvas, 'Canvas', [
      leafBind(segmented<State['canvas']['unit']>({
        label: 'Unit',
        options: [{ value: 'mm', label: 'Millimetres' }, { value: 'px', label: 'Pixels' }],
        value: state.canvas.unit,
        // Only the name changes: the numbers stay as they are.
        onChange: (v) => { state.canvas.unit = v; refreshAll(); on.change(); },
      }), 'canvas', 'unit'),
      typed('canvas', 'w', 'Width', 10, 20000, 1),
      typed('canvas', 'h', 'Height', 10, 20000, 1),
      flag('canvas', 'seamless', 'Seamless tile'),
      flag('canvas', 'tiles', 'Preview 2×2'),
  ]);

  // Grid
  // One angle, two sliders: Rotation here for the dot shapes, Line angle among the line's own controls.
  const angleSlider = (label: string): UiControl<number> => slider({
    label, min: -90, max: 90, step: 1, value: state.grid.angle, format: deg,
    onChange: (v) => { state.grid.angle = v; changed(); },
  });
  const gridAngle = leafBind(angleSlider('Rotation'), 'grid', 'angle');
  const lineAngle = leafBind(angleSlider('Line angle'), 'grid', 'angle');
  const grid = iconSection(ICONS.grid, 'Grid', [
      leafBind(segmented<GridType>({
        label: 'Grid',
        options: [{ value: 'square', label: 'Square' }, { value: 'diag', label: '45°' }, { value: 'hex', label: 'Hex' }],
        value: state.grid.type,
        onChange: (v) => { state.grid.type = v; changed(); },
      }), 'grid', 'type'),
      typed('grid', 'cell', 'Cell', 0.3, 100, 0.1),
      gridAngle,
  ]);

  // Shape
  const shapeBody = h('div', 'tool-group');
  shapeBody.append(
    flag('xform', 'follow', 'Grid follows shape'),
    num('xform', 'sx', 'Stretch X', 0.2, 3, 0.01, times),
    num('xform', 'sy', 'Stretch Y', 0.2, 3, 0.01, times),
    num('xform', 'elongate', 'Elongate', 0, 3, 0.01, times),
    num('xform', 'skew', 'Skew X', -60, 60, 1, deg),
    num('xform', 'skewY', 'Skew Y', -60, 60, 1, deg),
    num('xform', 'rot', 'Rotation', -180, 180, 1, deg),
    button({ label: 'Reset shape', variant: 'ghost', onClick: () => { Object.assign(state.xform, defaultXform()); refreshAll(); on.change(); } }).el,
  );
  const lineBody = h('div', 'tool-group');
  lineBody.append(
    lineAngle,
    leafBind(segmented<State['line']['wave']>({
      label: 'Wave',
      options: [{ value: 'sine', label: 'Sine' }, { value: 'zigzag', label: 'Zigzag' }],
      value: state.line.wave,
      onChange: (v) => { state.line.wave = v; changed(); },
    }), 'line', 'wave'),
    num('line', 'amp', 'Wave height', 0, 40, 0.1, mm),
    num('line', 'length', 'Wave length', 2, 400, 1, mm),
    num('line', 'shift', 'Row shift', 0, 1, 0.01, pct),
    num('line', 'warp', 'Distortion', 0, 60, 0.1, mm),
    num('line', 'warpScale', 'Distortion size', 5, 400, 1, mm),
    num('line', 'seed', 'Seed', 1, 99, 1, String),
    button({ label: 'Reset line', variant: 'ghost', onClick: () => { Object.assign(state.line, defaultLine()); refreshAll(); on.change(); } }).el,
  );
  const glassBody = h('div', 'tool-group');
  const glassMore = h('div', 'tool-group');
  glassMore.append(
    num('glass', 'width', 'Glass band', 2, 200, 0.5, mm),
    num('glass', 'angle', 'Glass angle', 0, 180, 1, deg),
    leafBind(segmented<State['glass']['profile']>({
      label: 'Glass profile',
      options: [{ value: 'flat', label: 'Flat' }, { value: 'round', label: 'Round' }],
      value: state.glass.profile,
      onChange: (v) => { state.glass.profile = v; changed(); },
    }), 'glass', 'profile'),
    button({ label: 'Reset glass', variant: 'ghost', onClick: () => { Object.assign(state.glass, defaultGlass()); refreshAll(); on.change(); } }).el,
  );
  glassBody.append(num('glass', 'amount', 'Glass', 0, 60, 0.1, mm), glassMore);
  const shape = iconSection(ICONS.shape, 'Shape', [
      leafBind(segmented<ShapeType>({
        label: 'Shape',
        options: [{ value: 'circle', label: 'Dot' }, { value: 'square', label: 'Square' }, { value: 'diamond', label: 'Diamond' }, { value: 'hexagon', label: 'Hex' }, { value: 'line', label: 'Line' }],
        value: state.grid.shape,
        onChange: (v) => { state.grid.shape = v; changed(); },
      }), 'grid', 'shape'),
      shapeBody,
      lineBody,
  ]);

  // Effects: the hard shadow and the glass.
  const round1 = (v: number) => Math.round(v * 10) / 10;
  const far = () => round1(Math.hypot(state.shadow.x, state.shadow.y));
  /** Where the shadow falls, in degrees clockwise from the right (90 = straight down). */
  const aim = () => (Math.round((Math.atan2(state.shadow.y, state.shadow.x) * 180) / Math.PI) + 360) % 360;
  const shiftX = slider({ label: 'Shift X', min: -60, max: 60, step: 0.1, value: state.shadow.x, format: mm, onChange: (v) => { state.shadow.x = v; distance.set(far()); direction.set(aim()); changed(); } });
  const shiftY = slider({ label: 'Shift Y', min: -60, max: 60, step: 0.1, value: state.shadow.y, format: mm, onChange: (v) => { state.shadow.y = v; distance.set(far()); direction.set(aim()); changed(); } });
  // Distance moves the shadow along the direction Shift X and Shift Y give it.
  const distance: UiControl<number> = slider({
    label: 'Distance', min: 0, max: 85, step: 0.1, value: far(), format: mm,
    onChange: (d) => {
      const len = Math.hypot(state.shadow.x, state.shadow.y);
      const [ux, uy] = len > 1e-6 ? [state.shadow.x / len, state.shadow.y / len] : [Math.SQRT1_2, Math.SQRT1_2];
      state.shadow.x = round1(Math.max(-60, Math.min(60, ux * d)));
      state.shadow.y = round1(Math.max(-60, Math.min(60, uy * d)));
      shiftX.set(state.shadow.x);
      shiftY.set(state.shadow.y);
      changed();
    },
  });
  // Direction turns the shadow around the shape and keeps its distance.
  const direction: UiControl<number> = slider({
    label: 'Direction', min: 0, max: 360, step: 1, value: aim(), format: deg,
    onChange: (a) => {
      const len = Math.hypot(state.shadow.x, state.shadow.y) || 2;
      const r = (a * Math.PI) / 180;
      state.shadow.x = round1(Math.max(-60, Math.min(60, Math.cos(r) * len)));
      state.shadow.y = round1(Math.max(-60, Math.min(60, Math.sin(r) * len)));
      shiftX.set(state.shadow.x);
      shiftY.set(state.shadow.y);
      distance.set(far());
      changed();
    },
  });
  const shadowBody = h('div', 'tool-group');
  shadowBody.append(
    bind(distance, far),
    bind(direction, aim),
    leafBind(shiftX, 'shadow', 'x'),
    leafBind(shiftY, 'shadow', 'y'),
    num('shadow', 'spread', 'Spread', -5, 20, 0.1, mm),
    color('shadow', 'color', 'Shadow colour'),
    flag('shadow', 'join', 'Join corners'),
    flag('shadow', 'only', 'Shadow only'),
    button({ label: 'Reset shadow', variant: 'ghost', onClick: () => { Object.assign(state.shadow, defaultShadow(), { on: true }); refreshAll(); on.change(); } }).el,
  );
  const effects = iconSection(ICONS.effects, 'Effects', [flag('shadow', 'on', 'Hard shadow'), shadowBody, glassBody]);
  shape.el.classList.add('tool-wrap');

  // Gradient
  const gradAngle = num('gradient', 'angle', 'Angle', 0, 360, 1, deg);
  const color2 = color('gradient', 'color2', 'Colour 2');
  const gradCurve = leafBind(curveEditor({
    label: 'Fade', from: 'Start', to: 'End', value: state.gradient.curve,
    onChange: (c) => { state.gradient.curve = c; changed(); },
  }), 'gradient', 'curve');
  const gradient = iconSection(ICONS.gradient, 'Gradient', [
      leafBind(segmented<State['gradient']['type']>({
        label: 'Type',
        options: [{ value: 'linear', label: 'Linear' }, { value: 'radial', label: 'Radial' }, { value: 'none', label: 'None' }],
        value: state.gradient.type,
        onChange: (v) => { state.gradient.type = v; changed(); },
      }), 'gradient', 'type'),
      gradAngle,
      leafBind(segmented<State['gradient']['colors']>({
        label: 'Colours',
        options: [{ value: '2', label: 'Two' }, { value: '3', label: 'Three' }],
        value: state.gradient.colors,
        onChange: (v) => { state.gradient.colors = v; changed(); },
      }), 'gradient', 'colors'),
      color('gradient', 'background', 'Background'),
      color('gradient', 'color1', 'Colour 1'),
      color2,
      gradCurve,
  ]);

  // Logo
  const drop = dropzone({ label: 'Drop an SVG logo', hint: 'or click to choose a file', accept: '.svg,image/svg+xml', onFile: (f) => on.logoFile(f) });
  const clear = button({ label: 'Use the demo mark', variant: 'ghost', onClick: () => on.clearLogo() });
  const logoBody = h('div', 'tool-group');
  logoBody.append(
    color('logo', 'color', 'Colour'),
    num('logo', 'size', 'Size', 0.05, 3, 0.01, pct),
    num('logo', 'x', 'Position X', 0, 1, 0.005, pct),
    num('logo', 'y', 'Position Y', 0, 1, 0.005, pct),
    num('logo', 'rotation', 'Rotation', -180, 180, 1, deg),
    num('logo', 'spread', 'Spread', 0, 150, 0.5, mm),
    num('logo', 'inset', 'Inset', 0, 15, 0.25, mm),
    leafBind(curveEditor({
      label: 'Halo fade', from: 'At the logo', to: 'End of spread', value: state.logo.curve,
      onChange: (c) => { state.logo.curve = c; changed(); },
    }), 'logo', 'curve'),
    leafBind(segmented<State['logo']['blend']>({
      label: 'Blend',
      options: [{ value: 'same', label: 'Same grid' }, { value: 'offset', label: 'Offset grid' }, { value: 'clear', label: 'Clear space' }],
      value: state.logo.blend,
      onChange: (v) => { state.logo.blend = v; changed(); },
    }), 'logo', 'blend'),
    flag('logo', 'core', 'Vector core'),
  );
  const logo = iconSection(ICONS.logo, 'Logo blend', [flag('logo', 'show', 'Show logo'), drop.el, clear.el, logoBody]);

  // Export
  const status = h('p', 'tool-status');
  status.setAttribute('role', 'status');
  const exportPng = button({ label: 'Export PNG', onClick: () => on.exportPng() });
  const actions = h('div', 'tool-actions');
  actions.append(
    button({ label: 'Export SVG', variant: 'solid', onClick: () => on.exportSvg() }).el,
    exportPng.el,
  );
  // Exports carry the settings: one can be opened again here.
  const pick = h('input') as HTMLInputElement;
  pick.type = 'file';
  pick.accept = '.svg,.png,image/svg+xml,image/png';
  pick.hidden = true;
  pick.addEventListener('change', () => { const f = pick.files?.[0]; pick.value = ''; if (f) on.settingsFile(f); });
  const open = button({ label: 'Load settings from an export', variant: 'ghost', onClick: () => pick.click() });
  open.el.title = 'An SVG or PNG exported here; it can also be dropped on the preview';
  const exportSection = iconSection(ICONS.export, 'Export', [status, actions, open.el, pick, button({ label: 'Reset everything', variant: 'ghost', onClick: () => on.reset() }).el]);

  /** Shows only the controls that apply. */
  const sync = () => {
    reveal(gridAngle, state.grid.shape !== 'line');
    reveal(shapeBody, state.grid.shape !== 'line');
    reveal(glassMore, state.glass.amount > 0);
    reveal(shadowBody, state.shadow.on);
    reveal(lineBody, state.grid.shape === 'line');
    reveal(gradAngle, state.gradient.type === 'linear');
    reveal(color2, state.gradient.colors === '3');
    reveal(gradCurve, state.gradient.type !== 'none');
    reveal(logoBody, state.logo.show);
    reveal(clear.el, state.logo.svg !== null);
    // Typed fields carry the unit beside their label.
    for (const u of unitTags) u.textContent = state.canvas.unit;
    exportPng.el.title = state.canvas.unit === 'mm' ? '8 px per mm' : 'One pixel per unit';
    mark();
  };
  function changed() { sync(); on.change(); }
  function refreshAll() { refresh(); sync(); }

  const el = h('aside', 'tool-panel ui-panel');
  el.setAttribute('aria-label', 'Controls');
  const body = h('div', 'tool-panel-body');
  body.append(canvas.el, grid.el, shape.el, effects.el, gradient.el, logo.el, exportSection.el, copyright());
  el.append(body);
  sync();

  return {
    el,
    refresh: refreshAll,
    setStatus: (text) => { status.textContent = text; },
    setLogoError: (message) => drop.set(message),
  };
}
