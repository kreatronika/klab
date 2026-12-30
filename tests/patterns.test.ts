import { describe, expect, it } from 'vitest';
import { copies, enlarge, fitTile, gridFor, place, rnd } from '../patterns/src/engine';
import { pngScale, toSvg } from '../patterns/src/exporter';
import { defaults, defaultsIn, setUnit, type State } from '../patterns/src/state';

const make = (over: (s: State) => void): State => { const s = defaults(); over(s); return s; };

describe('pattern grid', () => {
  it('fills the tile with whole columns and rows', () => {
    const g = gridFor(make((s) => { s.tile.w = 210; s.tile.h = 130; s.layout.grid = 'square'; s.layout.spacing = 48; }));
    expect(g.cols).toBe(4);
    expect(g.rows).toBe(3);
    expect(g.px * g.cols).toBeCloseTo(210);
    expect(g.py * g.rows).toBeCloseTo(130);
  });
  it('keeps an even number of rows when rows are shifted', () => {
    for (const grid of ['brick', 'diamond', 'hex'] as const) {
      const g = gridFor(make((s) => { s.tile.h = 150; s.layout.grid = grid; s.layout.spacing = 50; }));
      expect(g.rows % 2).toBe(0);
    }
  });
  it('places one motif per grid point, inside the tile', () => {
    const s = make((st) => { st.layout.grid = 'hex'; st.random.jitter = 1; st.random.seed = 7; });
    const g = gridFor(s);
    const all = place(s);
    expect(all.length).toBe(g.cols * g.rows);
    for (const m of all) {
      expect(m.x).toBeGreaterThanOrEqual(0);
      expect(m.x).toBeLessThan(s.tile.w);
      expect(m.y).toBeGreaterThanOrEqual(0);
      expect(m.y).toBeLessThan(s.tile.h);
    }
  });
});

describe('pattern tile from the grid', () => {
  it('sizes the tile so the grid keeps the asked spacing and its proportions', () => {
    const s = make((st) => { st.layout.grid = 'hex'; st.layout.spacing = 663; st.layout.fit = true; st.layout.cols = 7; st.layout.rows = 8; });
    expect(fitTile(s)).toBe(true);
    expect(s.tile.w).toBe(7 * 663);
    expect(s.tile.h).toBe(Math.round(8 * 663 * Math.sqrt(3) / 2));
    const g = gridFor(s);
    expect([g.cols, g.rows]).toEqual([7, 8]);
    expect(g.px).toBeCloseTo(663);
    expect(g.py / g.px).toBeCloseTo(Math.sqrt(3) / 2, 3);
    expect(fitTile(s)).toBe(false);
  });
  it('pairs up shifted rows, and leaves the tile alone when off or scattered', () => {
    const odd = make((st) => { st.layout.grid = 'brick'; st.layout.fit = true; st.layout.cols = 3; st.layout.rows = 5; });
    fitTile(odd);
    expect(gridFor(odd).rows).toBe(6);
    const off = make((st) => { st.layout.cols = 3; });
    expect(fitTile(off)).toBe(false);
    const scattered = make((st) => { st.layout.fit = true; st.layout.mode = 'scatter'; });
    expect(fitTile(scattered)).toBe(false);
    expect(scattered.tile.w).toBe(1600);
  });
});

describe('pattern sample size', () => {
  it('doubles a scattered tile at the same density, and shows the same area', () => {
    const s = make((st) => { st.layout.mode = 'scatter'; st.layout.count = 20; st.tile.repeat = 4; });
    enlarge(s, 2);
    expect([s.tile.w, s.tile.h, s.layout.count, s.tile.repeat]).toEqual([3200, 3200, 80, 2]);
    expect(place(s).length).toBe(80);
    enlarge(s, 0.5);
    expect([s.tile.w, s.tile.h, s.layout.count, s.tile.repeat]).toEqual([1600, 1600, 20, 4]);
  });
  it('doubles the columns and rows of a fitted grid, the tile otherwise', () => {
    const fitted = make((st) => { st.layout.fit = true; st.layout.cols = 6; st.layout.rows = 4; });
    enlarge(fitted, 2);
    expect([fitted.layout.cols, fitted.layout.rows]).toEqual([12, 8]);
    const free = make((st) => { st.layout.grid = 'square'; });
    const before = place(free).length;
    enlarge(free, 2);
    expect(free.tile.w).toBe(3200);
    expect(place(free).length).toBe(before * 4);
  });
});

describe('pattern randomness', () => {
  it('is the same for the same seed and differs for another', () => {
    const a = make((s) => { s.random.rotation = 180; s.random.sizeMin = 0.5; s.random.sizeMax = 1.5; });
    expect(place(a)).toEqual(place(a));
    const b = make((s) => { s.random.rotation = 180; s.random.sizeMin = 0.5; s.random.sizeMax = 1.5; s.random.seed = 2; });
    expect(place(b)).not.toEqual(place(a));
  });
  it('keeps turns and sizes in their ranges, turns on the step', () => {
    const s = make((st) => { st.motif.rotation = 10; st.random.rotation = 90; st.random.step = 45; st.random.sizeMin = 0.6; st.random.sizeMax = 1.4; st.layout.spacing = 20; });
    const all = place(s);
    expect(all.length).toBeGreaterThan(50);
    for (const m of all) {
      expect(Math.abs(m.rot - 10)).toBeLessThanOrEqual(90);
      expect(Math.abs(((m.rot - 10) / 45) % 1)).toBeCloseTo(0);
      expect(m.scale).toBeGreaterThanOrEqual(0.6);
      expect(m.scale).toBeLessThanOrEqual(1.4);
    }
    expect(new Set(all.map((m) => m.rot)).size).toBeGreaterThan(2);
  });
  it('changing the turn range leaves the sizes alone', () => {
    const a = make((s) => { s.random.sizeMin = 0.5; s.random.sizeMax = 2; });
    const b = make((s) => { s.random.sizeMin = 0.5; s.random.sizeMax = 2; s.random.rotation = 120; });
    expect(place(b).map((m) => m.scale)).toEqual(place(a).map((m) => m.scale));
  });
  it('drops about the asked share and mirrors about half', () => {
    const s = make((st) => { st.layout.spacing = 8; st.random.drop = 0.3; st.random.mirror = true; });
    const full = gridFor(s).cols * gridFor(s).rows;
    const all = place(s);
    expect(all.length / full).toBeGreaterThan(0.6);
    expect(all.length / full).toBeLessThan(0.8);
    const flipped = all.filter((m) => m.flip).length / all.length;
    expect(flipped).toBeGreaterThan(0.4);
    expect(flipped).toBeLessThan(0.6);
  });
  it('uses all three palette colours, and one index otherwise', () => {
    const p = make((s) => { s.motif.colors = 'palette'; s.layout.spacing = 15; });
    expect(new Set(place(p).map((m) => m.color))).toEqual(new Set([0, 1, 2]));
    expect(new Set(place(make(() => {})).map((m) => m.color))).toEqual(new Set([0]));
  });
  it('gives even numbers', () => {
    let sum = 0;
    for (let i = 0; i < 4000; i++) sum += rnd(3, i, 2);
    expect(sum / 4000).toBeGreaterThan(0.47);
    expect(sum / 4000).toBeLessThan(0.53);
  });
});

describe('pattern scatter', () => {
  it('places the asked count, spread out around the edges too', () => {
    const s = make((st) => { st.tile.w = 200; st.tile.h = 200; st.layout.mode = 'scatter'; st.layout.count = 40; });
    const all = place(s);
    expect(all.length).toBe(40);
    let near = Infinity;
    for (let i = 0; i < all.length; i++) for (let j = 0; j < i; j++) {
      const dx = Math.abs(all[i].x - all[j].x);
      const dy = Math.abs(all[i].y - all[j].y);
      near = Math.min(near, Math.hypot(Math.min(dx, 200 - dx), Math.min(dy, 200 - dy)));
    }
    // An even spread of 40 in 200 × 200 is about 32 apart; pure chance leaves pairs a few mm apart.
    expect(near).toBeGreaterThan(14);
  });
  it('a higher count keeps the motifs already there', () => {
    const a = place(make((s) => { s.layout.mode = 'scatter'; s.layout.count = 10; }));
    const b = place(make((s) => { s.layout.mode = 'scatter'; s.layout.count = 20; }));
    expect(b.slice(0, 10)).toEqual(a);
  });
});

describe('pattern units', () => {
  it('converts lengths at 8 px per mm, there and back', () => {
    const s = defaults();
    expect(s.tile.unit).toBe('px');
    setUnit(s, 'mm');
    expect([s.tile.w, s.tile.h, s.motif.size, s.layout.spacing]).toEqual([200, 200, 30, 50]);
    setUnit(s, 'px');
    expect(s).toEqual(defaults());
  });
  it('places the same pattern in either unit', () => {
    const px = place(defaults());
    const mm = place(defaultsIn('mm'));
    expect(mm.length).toBe(px.length);
    expect(mm[5].x * 8).toBeCloseTo(px[5].x);
    expect(mm[5].rot).toBe(px[5].rot);
  });
  it('sizes the SVG in the tile unit', () => {
    const art = (s: State) => ({ items: place(s), vb: { x: 0, y: 0, w: 10, h: 10 }, markup: ['<path d="M0 0h10v10z"/>'], imgs: [] });
    const px = defaults();
    expect(toSvg(px, art(px))).toContain('width="1600" height="1600" viewBox="0 0 1600 1600"');
    const mm = defaultsIn('mm');
    expect(toSvg(mm, art(mm))).toContain('width="200mm" height="200mm" viewBox="0 0 200 200"');
  });
});

describe('pattern PNG size', () => {
  it('keeps the asked scale, or fits the side and area limits', () => {
    expect(pngScale(defaults(), 1)).toBe(1);
    const big = make((s) => { s.tile.w = 16384; s.tile.h = 8192; });
    expect(pngScale(big, 1)).toBe(0.5);
    const k = pngScale(big, 1, 4096 * 4096);
    expect(big.tile.w * k * big.tile.h * k).toBeCloseTo(4096 * 4096, -1);
  });
});

describe('pattern wrap', () => {
  it('draws once when the motif is clear of the edges', () => {
    expect(copies(100, 100, 20, 200, 200)).toEqual([[0, 0]]);
  });
  it('comes back on the other side of an edge it crosses', () => {
    expect(copies(10, 100, 20, 200, 200)).toEqual([[0, 0], [200, 0]]);
    expect(copies(195, 100, 20, 200, 200)).toEqual([[-200, 0], [0, 0]]);
  });
  it('a corner gives four copies', () => {
    expect(copies(5, 5, 20, 200, 200).length).toBe(4);
  });
  it('a motif larger than the tile repeats as often as it shows', () => {
    expect(copies(50, 50, 120, 100, 100).length).toBe(9);
  });
});
