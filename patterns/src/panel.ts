/** The control panel: Tile, Motif, Layout, Randomise and Export. Controls write into the state and call `change`. */
import { button, dropzone, reveal, segmented, slider } from '../../shared/ui';
import { h } from '../../shared/ui/dom';
import { copyright } from '../../shared/tool/copyright';
import { createBinder, iconSection } from '../../shared/tool/binder';
import { createFields } from '../../shared/tool/fields';
import { numberField } from '../../shared/tool/numberField';
import { enlarge, fitRows, fitTile, MAX_CELLS, MAX_COUNT } from './engine';
import { defaults, defaultsIn, setUnit, type ColorMode, type GridType, type LayoutMode, type State, type Unit } from './state';

export interface PanelHandlers {
  change(): void;
  motifFile(file: File): void;
  /** Back to the demo mark. */
  clearMotif(): void;
  exportSvg(): void;
  exportPng(): void;
  reset(): void;
}

export interface Panel {
  el: HTMLElement;
  /** Shows the state's current values. */
  refresh(): void;
  setStatus(text: string): void;
  setMotifError(message: string | undefined): void;
}

const svg = (d: string) => `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICONS = {
  tile: svg('<rect x="2.5" y="2.5" width="11" height="11" rx="1"/><path d="M8 2.5v11M2.5 8h11"/>'),
  motif: svg('<path d="M8 2.65l1.7 3.6 3.9.5-2.9 2.700.8 3.900L8 11l-3.500 1.900.8-3.900-2.900-2.700 3.900-.5z"/>'),
  layout: svg('<circle cx="4" cy="4" r="1.2"/><circle cx="12" cy="4" r="1.2"/><circle cx="8" cy="8" r="1.2"/><circle cx="4" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/>'),
  random: svg('<rect x="2.5" y="2.5" width="11" height="11" rx="2"/><path d="M5.500 5.500h.01M10.500 5.500h.01M8 8h.01M5.500 10.500h.01M10.500 10.500h.01"/>'),
  export: svg('<path d="M8 2.500v8M4.800 7.500L8 10.700l3.200-3.200M3 13.500h10"/>'),
};

export function createPanel(state: State, on: PanelHandlers): Panel {
  const { bind, refresh, mark } = createBinder(() => { refreshAll(); on.change(); });
  const f = createFields(state, defaults(), bind, changed);
  /** A length has a control per unit (their ranges differ); only the current unit's one shows. */
  const UNITS: Unit[] = ['px', 'mm'];
  const initial = { px: defaultsIn('px'), mm: defaultsIn('mm') };
  type Range = [min: number, max: number, step: number];
  const length = (group: 'tile' | 'motif' | 'layout', key: string, label: string, range: Record<Unit, Range>, typed = false) => {
    const leaf = state[group] as unknown as Record<string, number>;
    const write = (v: number) => { leaf[key] = v; changed(); };
    const make = (unit: Unit) => {
      const [min, max, step] = range[unit];
      const c = typed
        ? numberField({ label, unit, min, max, step, value: leaf[key], onChange: write })
        : slider({ label, min, max, step, value: leaf[key], format: (v) => `${v} ${unit}`, onChange: write });
      return bind(c, () => leaf[key], (initial[unit][group] as unknown as Record<string, number>)[key], (v) => { leaf[key] = v; });
    };
    return { px: make('px'), mm: make('mm') };
  };
  const both = (l: Record<Unit, HTMLElement>) => [l.px, l.mm];
  const deg = (v: number) => `${v}°`;
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const times = (v: number) => `×${v.toFixed(2)}`;

  const unit = bind(
    segmented<Unit>({ label: 'Unit', options: [{ value: 'px', label: 'Pixels' }, { value: 'mm', label: 'Millimetres' }], value: state.tile.unit, onChange: (v) => { setUnit(state, v); refreshAll(); on.change(); } }),
    () => state.tile.unit, 'px' as Unit, (v) => setUnit(state, v),
  );
  const width = length('tile', 'w', 'Width', { px: [16, 40000, 1], mm: [2, 5000, 0.5] }, true);
  const height = length('tile', 'h', 'Height', { px: [16, 40000, 1], mm: [2, 5000, 0.5] }, true);
  const fit = f.flag('layout', 'fit', 'Size from the grid');
  const cols = f.num('layout', 'cols', 'Columns', 1, MAX_CELLS, 1, String);
  const rows = f.num('layout', 'rows', 'Rows', 1, MAX_CELLS, 1, () => String(fitRows(state)));
  const resize = (k: number) => () => { enlarge(state, k); refreshAll(); on.change(); };
  const sample = h('div', 'tool-actions');
  sample.append(
    button({ label: 'Sample × 2', title: 'Twice the tile each way, same motif size and density: the repeat comes half as often', onClick: resize(2) }).el,
    button({ label: 'Sample ÷ 2', title: 'Half the tile each way, same motif size and density', onClick: resize(0.5) }).el,
  );
  const tile = iconSection(ICONS.tile, 'Tile', [
    unit, fit, cols, rows, ...both(width), ...both(height), sample,
    f.color('tile', 'background', 'Background'),
    f.num('tile', 'repeat', 'Preview repeat', 1, 4, 1, (v) => `${v} × ${v}`),
  ]);

  const drop = dropzone({ label: 'Drop an SVG motif', hint: 'or click to choose a file', accept: '.svg,image/svg+xml', onFile: (file) => on.motifFile(file) });
  const clear = button({ label: 'Use the demo mark', variant: 'ghost', onClick: () => on.clearMotif() });
  const color1 = f.color('motif', 'color', 'Colour');
  const color2 = f.color('motif', 'color2', 'Colour 2');
  const color3 = f.color('motif', 'color3', 'Colour 3');
  const size = length('motif', 'size', 'Size', { px: [8, 2400, 1], mm: [2, 300, 0.5] });
  const motif = iconSection(ICONS.motif, 'Motif', [
    drop.el, clear.el,
    ...both(size),
    f.num('motif', 'rotation', 'Rotation', -180, 180, 1, deg),
    f.choice<'motif', ColorMode>('motif', 'colors', 'Colours', [{ value: 'original', label: 'Original' }, { value: 'single', label: 'One' }, { value: 'palette', label: 'Palette' }]),
    color1, color2, color3,
  ]);

  const gridType = f.choice<'layout', GridType>('layout', 'grid', 'Grid', [
    { value: 'square', label: 'Square' }, { value: 'brick', label: 'Brick' }, { value: 'diamond', label: 'Diamond' }, { value: 'hex', label: 'Hex' },
  ]);
  gridType.classList.add('pt-two');
  const spacing = length('layout', 'spacing', 'Spacing', { px: [16, 3200, 1], mm: [4, 400, 0.5] });
  const count = f.num('layout', 'count', 'Count', 1, MAX_COUNT, 1, String);
  const layout = iconSection(ICONS.layout, 'Layout', [
    f.choice<'layout', LayoutMode>('layout', 'mode', 'Placement', [{ value: 'grid', label: 'Grid' }, { value: 'scatter', label: 'Scatter' }]),
    gridType, ...both(spacing), count,
  ]);

  const jitter = f.num('random', 'jitter', 'Position', 0, 1, 0.01, pct);
  const random = iconSection(ICONS.random, 'Randomise', [
    f.num('random', 'seed', 'Seed', 1, 999, 1, String),
    button({ label: 'Shuffle', onClick: () => { state.random.seed = 1 + Math.floor(Math.random() * 999); refreshAll(); on.change(); } }).el,
    f.num('random', 'rotation', 'Rotation', 0, 180, 1, (v) => `±${v}°`),
    f.num('random', 'step', 'Rotation step', 0, 180, 15, (v) => (v ? deg(v) : 'Free')),
    f.num('random', 'sizeMin', 'Size from', 0.2, 3, 0.05, times),
    f.num('random', 'sizeMax', 'Size to', 0.2, 3, 0.05, times),
    jitter,
    f.flag('random', 'mirror', 'Mirror half'),
    f.num('random', 'drop', 'Leave out', 0, 0.9, 0.01, pct),
    button({ label: 'Reset randomness', variant: 'ghost', onClick: () => { Object.assign(state.random, defaults().random); refreshAll(); on.change(); } }).el,
  ]);

  const status = h('p', 'tool-status');
  status.setAttribute('role', 'status');
  const actions = h('div', 'tool-actions');
  actions.append(
    button({ label: 'Export SVG', variant: 'solid', onClick: () => on.exportSvg() }).el,
    button({ label: 'Export PNG', title: 'One tile: pixel for pixel, or 8 px per mm', onClick: () => on.exportPng() }).el,
  );
  const exportSection = iconSection(ICONS.export, 'Export', [status, actions, button({ label: 'Reset everything', variant: 'ghost', onClick: () => on.reset() }).el]);

  /** Shows only the controls that apply. */
  const sync = () => {
    const grid = state.layout.mode === 'grid';
    reveal(gridType, grid);
    const fitted = grid && state.layout.fit;
    reveal(fit, grid);
    reveal(cols, fitted);
    reveal(rows, fitted);
    for (const u of UNITS) {
      const off = state.tile.unit !== u;
      reveal(width[u], !off && !fitted);
      reveal(height[u], !off && !fitted);
      reveal(size[u], !off);
      reveal(spacing[u], !off && grid);
    }
    reveal(jitter, grid);
    reveal(count, !grid);
    reveal(color1, state.motif.colors !== 'original');
    reveal(color2, state.motif.colors === 'palette');
    reveal(color3, state.motif.colors === 'palette');
    reveal(clear.el, state.motif.svg !== null);
    mark();
  };
  // A fitted tile follows the grid: its width and height are rewritten before anything is shown.
  function changed() { if (fitTile(state)) refresh(); sync(); on.change(); }
  function refreshAll() { fitTile(state); refresh(); sync(); }

  const el = h('aside', 'tool-panel ui-panel');
  el.setAttribute('aria-label', 'Controls');
  const body = h('div', 'tool-panel-body');
  body.append(tile.el, motif.el, layout.el, random.el, exportSection.el, copyright());
  el.append(body);
  sync();

  return {
    el,
    refresh: refreshAll,
    setStatus: (text) => { status.textContent = text; },
    setMotifError: (message) => drop.set(message),
  };
}
