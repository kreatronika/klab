import { describe, expect, it } from 'vitest';
import { evalCurve, presetCurve } from '../halftone/src/curve';
import { buildLayers, latticeFor, shapeSize, unitShape } from '../halftone/src/engine';
import { fieldSampler, signedDistance } from '../halftone/src/sdf';
import { pngBytesWithSettings, settingsElement, settingsFromPng, settingsFromSvg } from '../halftone/src/settings';
import { defaults, mergeState } from '../halftone/src/state';

describe('curve', () => {
  it('passes through its points and stays within 0..1', () => {
    const c = presetCurve('soft');
    for (const p of c.pts) expect(evalCurve(c, p.x)).toBeCloseTo(p.y, 5);
    for (let i = 0; i <= 100; i++) {
      const v = evalCurve(c, i / 100);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });
  it('a smooth falling curve never rises', () => {
    const c = presetCurve('tail');
    let last = 1;
    for (let i = 0; i <= 200; i++) { const v = evalCurve(c, i / 200); expect(v).toBeLessThanOrEqual(last + 1e-9); last = v; }
  });
  it('is flat outside its first and last point', () => {
    const c = { mode: 'linear' as const, pts: [{ x: 0.2, y: 0.7 }, { x: 0.6, y: 0.1 }] };
    expect(evalCurve(c, 0)).toBe(0.7);
    expect(evalCurve(c, 1)).toBe(0.1);
  });
});

describe('shape sizes', () => {
  const state = defaults();
  state.grid.cell = 20;
  const lat = (type: 'square' | 'diag' | 'hex') => latticeFor({ ...state, grid: { ...state.grid, type } });
  it('squares on the 45° grid meet at half coverage and fill the cell at full', () => {
    expect(shapeSize('square', lat('diag'), 0.5)).toBeCloseTo(10, 5);
    expect(shapeSize('square', lat('diag'), 1)).toBeCloseTo(20, 5);
  });
  it('diamonds tile the 45° grid and hexagons the hex grid at full coverage', () => {
    expect(shapeSize('diamond', lat('diag'), 1)).toBeCloseTo(10, 5);
    expect(shapeSize('hexagon', lat('hex'), 1)).toBeCloseTo(20 / Math.sqrt(3), 5);
  });
  it('circles reach the far corner of the cell at full coverage and grow all the way', () => {
    expect(shapeSize('circle', lat('diag'), 1)).toBeCloseTo(10, 5);
    expect(shapeSize('circle', lat('hex'), 1)).toBeCloseTo(20 / Math.sqrt(3), 5);
    expect(shapeSize('circle', lat('square'), 1)).toBeCloseTo(Math.hypot(20, 20) / 2, 5);
    for (const type of ['square', 'diag', 'hex'] as const) {
      let last = 0;
      for (let i = 1; i <= 100; i++) { const r = shapeSize('circle', lat(type), i / 100); expect(r).toBeGreaterThan(last); last = r; }
    }
  });
});

describe('lattice', () => {
  it('seamless pitches divide the tile, with an even row count when staggered', () => {
    const s = defaults();
    s.canvas = { w: 1000, h: 700, unit: 'mm', seamless: true, tiles: false };
    s.grid.cell = 23;
    for (const type of ['square', 'diag', 'hex'] as const) {
      s.grid.type = type;
      const l = latticeFor(s);
      expect(1000 / l.px).toBeCloseTo(Math.round(1000 / l.px), 6);
      const rows = 700 / l.py;
      expect(rows).toBeCloseTo(Math.round(rows), 6);
      if (l.stagger) expect(Math.round(rows) % 2).toBe(0);
    }
  });
});

describe('signed distance', () => {
  const w = 40;
  const h = 30;
  const mask = new Uint8Array(w * h);
  for (let y = 10; y < 20; y++) for (let x = 10; x < 30; x++) mask[y * w + x] = 1;
  const sample = fieldSampler(signedDistance(mask, w, h), w, h, 1);
  it('is negative inside, positive outside, about zero on the edge', () => {
    expect(sample(20, 13)).toBeCloseTo(-3, 5);
    expect(sample(5, 15)).toBeCloseTo(5, 5);
    expect(Math.abs(sample(10, 15))).toBeLessThan(0.6);
  });
});

describe('layers', () => {
  it('draws only colour 1 without a logo, and a logo layer where the halo beats the background', () => {
    const s = defaults();
    s.canvas = { w: 300, h: 300, unit: 'mm', seamless: false, tiles: false };
    expect(buildLayers(s, null).layers.map((l) => l.id)).toEqual(['halftone-1']);
    s.logo.color = '#ff0d0d';
    const disc = { sample: (x: number, y: number) => Math.hypot(x - 150, y - 220) - 30 };
    const withLogo = buildLayers(s, disc).layers;
    expect(withLogo.map((l) => l.id)).toEqual(['halftone-1', 'logo-halo']);
    expect(withLogo[1].color).toBe('#ff0d0d');
  });
  it('three colours add a second layer where coverage passes half', () => {
    const s = defaults();
    s.canvas = { w: 300, h: 300, unit: 'mm', seamless: false, tiles: false };
    s.gradient.colors = '3';
    expect(buildLayers(s, null).layers.map((l) => l.id)).toEqual(['halftone-1', 'halftone-2']);
  });
});

describe('shape transform', () => {
  const pts = (shape: 'diamond' | 'hexagon' | 'square') => unitShape(shape, 1).map((c) => c.p);
  const angleAt = (p: number[][], i: number) => {
    const a = p[(i + p.length - 1) % p.length];
    const b = p[(i + 1) % p.length];
    const u = [a[0] - p[i][0], a[1] - p[i][1]];
    const v = [b[0] - p[i][0], b[1] - p[i][1]];
    return (Math.acos((u[0] * v[0] + u[1] * v[1]) / (Math.hypot(u[0], u[1]) * Math.hypot(v[0], v[1]))) * 180) / Math.PI;
  };
  it('an elongated diamond keeps its 90° apexes and gains straight sides', () => {
    const p = pts('diamond');
    expect(p).toHaveLength(6);
    expect(p[0]).toEqual([0, -2]);
    expect(angleAt(p, 0)).toBeCloseTo(90, 6);
    expect(angleAt(p, 3)).toBeCloseTo(90, 6);
    expect(p[1][0]).toBe(p[2][0]);
  });
  it('an elongated hexagon keeps its 120° apexes and its six corners', () => {
    const p = pts('hexagon');
    expect(p).toHaveLength(6);
    expect(angleAt(p, 0)).toBeCloseTo(120, 6);
    expect(angleAt(p, 3)).toBeCloseTo(120, 6);
    expect(p[3][1] - p[0][1]).toBeCloseTo(4, 6);
  });
  it('a stretched dot is drawn with curves, a plain one with arcs', () => {
    const s = defaults();
    s.canvas = { w: 60, h: 60, unit: 'mm', seamless: false, tiles: false };
    const disc = { sample: (x: number, y: number) => Math.hypot(x - 30, y - 30) - 10 };
    expect(buildLayers(s, disc).layers[0].d).toMatch(/a[\d.]+,/);
    s.xform.sx = 2;
    const d = buildLayers(s, disc).layers[0].d;
    expect(d).toContain('C');
    expect(d).not.toMatch(/a[\d.]+,/);
  });
});

describe('grid follows shape', () => {
  const state = (type: 'diag' | 'hex', shape: 'diamond' | 'hexagon') => {
    const s = defaults();
    s.grid = { type, shape, cell: 20, angle: 0 };
    s.xform.elongate = 0.75;
    return s;
  };
  it('rows open up by the straight part of an elongated hexagon or diamond, so they still tile', () => {
    const hex = latticeFor(state('hex', 'hexagon'));
    const r = 20 / Math.sqrt(3);
    expect(hex.ry).toBeCloseTo(1.5 * r + 2 * 0.75 * r, 6);
    const dia = latticeFor(state('diag', 'diamond'));
    expect(dia.ry).toBeCloseTo(10 + 2 * 0.75 * 10, 6);
  });
  it('leaves the lattice alone when switched off, and for lines', () => {
    const s = state('hex', 'hexagon');
    s.xform.follow = false;
    s.xform.sx = 2;
    expect(latticeFor(s)).toMatchObject({ a: 1, b: 0, d: 1 });
    expect(latticeFor(s).ry).toBeCloseTo(latticeFor(s).py, 9);
    s.xform.follow = true;
    s.grid.shape = 'line' as never;
    expect(latticeFor(s).a).toBe(1);
  });
  it('a seamless tile still holds a whole number of stretched columns and an even number of rows', () => {
    const s = state('hex', 'hexagon');
    s.canvas = { w: 300, h: 410, unit: 'mm', seamless: true, tiles: false };
    s.xform.sx = 1.3;
    s.xform.sy = 0.8;
    s.xform.skew = 25;
    const l = latticeFor(s);
    expect(l.b).toBe(0);
    const cols = 300 / (l.a * l.px);
    const rows = 410 / (l.d * l.ry);
    expect(cols).toBeCloseTo(Math.round(cols), 6);
    expect(rows).toBeCloseTo(Math.round(rows), 6);
    expect(Math.round(rows) % 2).toBe(0);
  });
});

describe('line effects', () => {
  const lines = () => {
    const s = defaults();
    s.canvas = { w: 120, h: 80, unit: 'mm', seamless: false, tiles: false };
    s.grid = { type: 'square', shape: 'line', cell: 8, angle: 0 };
    s.gradient.curve = { mode: 'linear', pts: [{ x: 0, y: 0.5 }, { x: 1, y: 0.5 }] };
    return s;
  };
  const ys = (d: string) => [...d.matchAll(/[ML][-\d.]+,([-\d.]+)/g)].map((m) => Number(m[1]));
  it('a plain line keeps to its row; a wave moves it by up to its height', () => {
    const s = lines();
    const flat = ys(buildLayers(s, null).layers[0].d.split('z')[3]);
    expect(Math.max(...flat) - Math.min(...flat)).toBeCloseTo(4, 1);
    s.line.amp = 5;
    const wavy = ys(buildLayers(s, null).layers[0].d.split('z')[3]);
    expect(Math.max(...wavy) - Math.min(...wavy)).toBeGreaterThan(12);
    expect(Math.max(...wavy) - Math.min(...wavy)).toBeLessThanOrEqual(14.01);
  });
  it('distortion changes with the seed and is repeatable', () => {
    const s = lines();
    s.line.warp = 6;
    const a = buildLayers(s, null).layers[0].d;
    expect(buildLayers(s, null).layers[0].d).toBe(a);
    s.line.seed = 2;
    expect(buildLayers(s, null).layers[0].d).not.toBe(a);
  });
});

describe('turned seamless tile', () => {
  const near = (v: number) => expect(v).toBeCloseTo(Math.round(v), 6);
  it('a turned grid still repeats: both tile edges are whole sums of the lattice steps', () => {
    for (const type of ['square', 'diag', 'hex'] as const) {
      const s = defaults();
      s.canvas = { w: 300, h: 410, unit: 'mm', seamless: true, tiles: false };
      s.grid = { type, shape: 'circle', cell: 7, angle: 30 };
      const l = latticeFor(s);
      expect((l.angle * 180) / Math.PI).toBeGreaterThan(27);
      expect((l.angle * 180) / Math.PI).toBeLessThan(33);
      const cos = Math.cos(l.angle);
      const sin = Math.sin(l.angle);
      // Lattice steps: along a row, and to the next row.
      const e1 = [l.a * l.px * cos, l.a * l.px * sin];
      const fx = (l.stagger ? (l.a * l.px) / 2 : 0) + l.b * l.ry;
      const fy = l.d * l.ry;
      const e2 = [fx * cos - fy * sin, fx * sin + fy * cos];
      const det = e1[0] * e2[1] - e2[0] * e1[1];
      for (const [x, y] of [[300, 0], [0, 410]]) {
        near((x * e2[1] - y * e2[0]) / det);
        near((e1[0] * y - e1[1] * x) / det);
      }
    }
  });
  it('turned lines cross each tile edge a whole number of times', () => {
    const s = defaults();
    s.canvas = { w: 300, h: 410, unit: 'mm', seamless: true, tiles: false };
    s.grid = { type: 'square', shape: 'line', cell: 7, angle: -40 };
    const l = latticeFor(s);
    expect((l.angle * 180) / Math.PI).toBeCloseTo(-40, 0);
    near((300 * Math.sin(l.angle)) / l.py);
    near((410 * Math.cos(l.angle)) / l.py);
  });
});

describe('glass', () => {
  const lines = () => {
    const s = defaults();
    s.canvas = { w: 120, h: 80, unit: 'mm', seamless: false, tiles: false };
    s.grid = { type: 'square', shape: 'line', cell: 8, angle: 0 };
    s.gradient.curve = { mode: 'linear', pts: [{ x: 0, y: 0.5 }, { x: 1, y: 0.5 }] };
    return s;
  };
  it('breaks each line at the band edges and slides the pieces along the bands', () => {
    const s = lines();
    const plain = buildLayers(s, null);
    s.glass = { amount: 3, width: 20, angle: 90, profile: 'flat' };
    const glazed = buildLayers(s, null);
    expect(glazed.dots).toBeGreaterThan(plain.dots * 5);
    // Upright bands slide the artwork up and down only: a piece spans a band's width, 3 mm each way.
    const piece = glazed.layers[0].d.split('z').find((d) => d.includes('M20,') || d.includes('M40,'))!;
    const pts = [...piece.matchAll(/[ML]([-\d.]+),([-\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(20, 1);
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(6 + 4, 1);
  });
  it('moves dots too, and does nothing at zero', () => {
    const s = lines();
    s.grid.shape = 'circle';
    const plain = buildLayers(s, null).layers[0].d;
    s.glass.width = 15;
    expect(buildLayers(s, null).layers[0].d).toBe(plain);
    s.glass.amount = 2;
    expect(buildLayers(s, null).layers[0].d).not.toBe(plain);
  });
});

describe('skew along y', () => {
  it('the lattice takes the same map as the shape, so skewed shapes still tile', () => {
    const s = defaults();
    s.canvas = { w: 100, h: 100, unit: 'mm', seamless: false, tiles: false };
    s.grid = { type: 'square', shape: 'square', cell: 10, angle: 0 };
    s.xform.skew = 20;
    s.xform.skewY = 30;
    const l = latticeFor(s);
    const tx = Math.tan((20 * Math.PI) / 180);
    const ty = Math.tan((30 * Math.PI) / 180);
    const cos = Math.cos(l.angle);
    const sin = Math.sin(l.angle);
    // One step along a row and one to the next row, against the unit square's skewed edges.
    expect(l.a * l.px * cos).toBeCloseTo(10, 6);
    expect(l.a * l.px * sin).toBeCloseTo(10 * ty, 6);
    expect(l.b * l.ry * cos - l.d * l.ry * sin).toBeCloseTo(10 * tx, 6);
    expect(l.b * l.ry * sin + l.d * l.ry * cos).toBeCloseTo(10, 6);
  });
  it('skews the drawn shape along y and leaves a plain shape alone', () => {
    const s = defaults();
    s.canvas = { w: 60, h: 60, unit: 'mm', seamless: false, tiles: false };
    s.grid = { type: 'square', shape: 'square', cell: 20, angle: 0 };
    s.xform.follow = false;
    const plain = buildLayers(s, null).layers[0].d;
    s.xform.skewY = 0;
    expect(buildLayers(s, null).layers[0].d).toBe(plain);
    s.xform.skewY = 25;
    expect(buildLayers(s, null).layers[0].d).not.toBe(plain);
  });
});

describe('hard shadow', () => {
  const flat = (shape: 'square' | 'line') => {
    const s = defaults();
    s.canvas = { w: 60, h: 60, unit: 'mm', seamless: false, tiles: false };
    s.grid = { type: 'square', shape, cell: 20, angle: 0 };
    s.gradient.curve = { mode: 'linear', pts: [{ x: 0, y: 0.25 }, { x: 1, y: 0.25 }] };
    return s;
  };
  /** Subpaths as point lists. */
  const subs = (d: string) => d.split('z').filter(Boolean).map((p) => [...p.matchAll(/([-\d.]+),([-\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]));
  it('is off by default and sits under the shapes when on', () => {
    const s = flat('square');
    expect(buildLayers(s, null).layers.map((l) => l.id)).toEqual(['halftone-1']);
    s.shadow = { on: true, x: 3, y: 4, color: '#ff0000', spread: 0, only: false, join: false };
    const layers = buildLayers(s, null).layers;
    expect(layers.map((l) => l.id)).toEqual(['shadow', 'halftone-1']);
    expect(layers[0].color).toBe('#ff0000');
    // Every shape again, moved by the shift.
    const shapes = subs(layers[1].d);
    const shades = subs(layers[0].d);
    expect(shades.length).toBe(shapes.length);
    shapes[0].forEach(([x, y], i) => { expect(shades[0][i][0]).toBeCloseTo(x + 3, 2); expect(shades[0][i][1]).toBeCloseTo(y + 4, 2); });
  });
  it('joined, a band runs between the outer corners of each shape and its shadow', () => {
    const s = flat('square');
    s.shadow = { on: true, x: 4, y: 4, color: '#ff0000', spread: 0, only: false, join: true };
    const [shadow, shapes] = buildLayers(s, null).layers;
    const shape = subs(shapes.d)[0];
    const band = subs(shadow.d)[1];
    expect(subs(shadow.d).length).toBe(subs(shapes.d).length * 2);
    // A 10 mm square moved down and right: the band joins its top right and bottom left corners.
    const xs = shape.map((p) => p[0]);
    const ys = shape.map((p) => p[1]);
    const corners = [[Math.max(...xs), Math.min(...ys)], [Math.min(...xs), Math.max(...ys)]];
    for (const [x, y] of corners) {
      expect(band.some((p) => Math.abs(p[0] - x) < 0.02 && Math.abs(p[1] - y) < 0.02)).toBe(true);
      expect(band.some((p) => Math.abs(p[0] - x - 4) < 0.02 && Math.abs(p[1] - y - 4) < 0.02)).toBe(true);
    }
  });
  it('lines cast a shadow too', () => {
    const s = flat('line');
    s.shadow = { on: true, x: 0, y: 3, color: '#ff0000', spread: 0, only: false, join: true };
    const layers = buildLayers(s, null).layers;
    expect(layers[0].id).toBe('shadow');
    expect(subs(layers[0].d).length).toBeGreaterThan(subs(layers[1].d).length);
  });
});

describe('hard shadow on dots', () => {
  const dots = () => {
    const s = defaults();
    s.canvas = { w: 60, h: 60, unit: 'mm', seamless: false, tiles: false };
    s.grid = { type: 'square', shape: 'circle', cell: 20, angle: 0 };
    s.gradient.curve = { mode: 'linear', pts: [{ x: 0, y: 0.25 }, { x: 1, y: 0.25 }] };
    s.shadow = { on: true, x: 4, y: 3, color: '#ff0000', spread: 0, only: false, join: true };
    return s;
  };
  const subs = (d: string) => d.split('z').filter(Boolean).map((p) => [...p.matchAll(/([-\d.]+),([-\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]));
  const turn = (p: number[][]) => Math.sign(p.reduce((a, v, i) => { const q = p[(i + 1) % p.length]; return a + v[0] * q[1] - q[0] * v[1]; }, 0));
  it('the copy and the joining band run the same way round, so they fill as one', () => {
    const shadow = buildLayers(dots(), null).layers[0];
    expect(shadow.id).toBe('shadow');
    expect(shadow.d).not.toContain('a');
    const turns = subs(shadow.d).map(turn);
    expect(new Set(turns).size).toBe(1);
  });
  it('spread grows the shadow past the dot on every side', () => {
    const s = dots();
    s.shadow.join = false;
    const width = (d: string) => { const xs = subs(d)[0].map((p) => p[0]); return Math.max(...xs) - Math.min(...xs); };
    const plain = width(buildLayers(s, null).layers[0].d);
    s.shadow.spread = 1.5;
    expect(width(buildLayers(s, null).layers[0].d)).toBeCloseTo(plain + 3, 1);
  });
  it('shadow only paints the shapes in the background colour', () => {
    const s = dots();
    s.shadow.only = true;
    const layers = buildLayers(s, null).layers;
    expect(layers.map((l) => l.color)).toEqual(['#ff0000', s.gradient.background]);
  });
});

describe('settings in exports', () => {
  const tuned = () => {
    const s = defaults();
    s.canvas = { w: 500, h: 600, unit: 'px', seamless: false, tiles: false };
    s.grid.cell = 22;
    s.logo.svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 2"><path d="M0 0h2v2z"/><!-- a & b --></svg>';
    return s;
  };

  it('come back from an SVG, the logo included', () => {
    const s = tuned();
    const svg = `<svg xmlns="http://www.w3.org/2000/svg">${settingsElement(s)}<path d="M0 0"/></svg>`;
    expect(settingsFromSvg(svg)).toEqual(s);
    // The logo's markup is escaped: the export stays one well-formed document.
    expect(settingsElement(s)).not.toMatch(/<svg|<path/);
  });

  it('come back from a PNG, which stays a valid chunk list', () => {
    const s = tuned();
    const end = [0, 0, 0, 0, 73, 69, 78, 68, 0xae, 0x42, 0x60, 0x82];
    const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, ...end]);
    const out = pngBytesWithSettings(png, s);
    expect(settingsFromPng(out)).toEqual(s);
    expect([...out.subarray(out.length - 12)]).toEqual(end);
    expect(settingsFromPng(png)).toBeNull();
  });

  it('are null for a file without them, and wrong values fall back to the defaults', () => {
    expect(settingsFromSvg('<svg xmlns="http://www.w3.org/2000/svg"/>')).toBeNull();
    const merged = mergeState({ canvas: { w: 'wide', h: 700 }, grid: null, extra: { a: 1 }, logo: { svg: 5, curve: null } });
    expect(merged.canvas.w).toBe(defaults().canvas.w);
    expect(merged.canvas.h).toBe(700);
    expect(merged.logo).toEqual(defaults().logo);
    expect(merged).not.toHaveProperty('extra');
  });
});

describe('clear space around the logo', () => {
  // A logo as a disc of radius 20 in the middle of a 100 x 100 canvas.
  const field = { sample: (x: number, y: number) => Math.hypot(x - 50, y - 50) - 20 };
  const flat = () => {
    const s = defaults();
    s.canvas = { w: 100, h: 100, unit: 'mm', seamless: false, tiles: false };
    s.grid = { type: 'square', shape: 'circle', cell: 5, angle: 0 };
    s.gradient.curve = { mode: 'linear', pts: [{ x: 0, y: 0.5 }, { x: 1, y: 0.5 }] };
    s.logo.spread = 20;
    s.logo.inset = 0;
    s.logo.curve = { mode: 'linear', pts: [{ x: 0, y: 1 }, { x: 1, y: 0 }] };
    return s;
  };
  const count = (d: string) => (d.match(/z/g) ?? []).length;

  it('leaves the logo and its edge empty, and draws no logo layer', () => {
    const s = flat();
    s.logo.blend = 'same';
    const same = buildLayers(s, field);
    s.logo.blend = 'clear';
    const clear = buildLayers(s, field);
    expect(clear.layers.map((l) => l.id)).not.toContain('logo');
    expect(clear.layers.length).toBe(1);
    expect(clear.dots).toBeLessThan(same.dots);
    expect(count(clear.layers[0].d)).toBeGreaterThan(200);
  });

  it('changes nothing without a logo', () => {
    const s = flat();
    const plain = buildLayers(s, null);
    s.logo.blend = 'clear';
    expect(buildLayers(s, null)).toEqual(plain);
  });
});
