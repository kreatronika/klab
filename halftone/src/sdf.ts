/** A signed distance field from a binary mask: the exact Euclidean transform (Felzenszwalb, Huttenlocher). */

const INF = 1e20;

/** 1D squared distance transform of `f` (stride `step` from `off`, length `n`), in place. */
function edt1d(f: Float64Array, off: number, step: number, n: number, d: Float64Array, v: Int32Array, z: Float64Array): void {
  let k = 0;
  v[0] = 0;
  z[0] = -INF;
  z[1] = INF;
  for (let q = 1; q < n; q++) {
    const fq = f[off + q * step] + q * q;
    let s: number;
    do {
      const p = v[k];
      s = (fq - (f[off + p * step] + p * p)) / (2 * q - 2 * p);
    } while (s <= z[k] && --k >= 0);
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = INF;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    const p = v[k];
    d[q] = (q - p) * (q - p) + f[off + p * step];
  }
  for (let q = 0; q < n; q++) f[off + q * step] = d[q];
}

function edt2d(grid: Float64Array, w: number, h: number): void {
  const n = Math.max(w, h);
  const d = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  for (let x = 0; x < w; x++) edt1d(grid, x, w, h, d, v, z);
  for (let y = 0; y < h; y++) edt1d(grid, y * w, 1, w, d, v, z);
}

/**
 * Distance in pixels to the mask's edge for every pixel: negative inside (mask > 0), positive
 * outside. An empty mask gives a large positive distance everywhere.
 */
export function signedDistance(mask: Uint8Array, w: number, h: number): Float32Array {
  const outside = new Float64Array(w * h);
  const inside = new Float64Array(w * h);
  for (let i = 0; i < mask.length; i++) {
    outside[i] = mask[i] ? 0 : INF;
    inside[i] = mask[i] ? INF : 0;
  }
  edt2d(outside, w, h);
  edt2d(inside, w, h);
  const out = new Float32Array(w * h);
  for (let i = 0; i < out.length; i++) {
    // Half a pixel each way puts the zero on the edge between an inside and an outside pixel.
    out[i] = mask[i] ? -(Math.sqrt(inside[i]) - 0.5) : Math.min(1e6, Math.sqrt(outside[i]) - 0.5);
  }
  return out;
}

/** Bilinear lookup of a field stored at `scale` pixels per unit; outside it, the nearest edge value plus the gap. */
export function fieldSampler(data: Float32Array, w: number, h: number, scale: number): (x: number, y: number) => number {
  return (x, y) => {
    const fx = x * scale - 0.5;
    const fy = y * scale - 0.5;
    const cx = fx < 0 ? 0 : fx > w - 1 ? w - 1 : fx;
    const cy = fy < 0 ? 0 : fy > h - 1 ? h - 1 : fy;
    const x0 = Math.min(w - 2, Math.floor(cx));
    const y0 = Math.min(h - 2, Math.floor(cy));
    const tx = cx - x0;
    const ty = cy - y0;
    const i = y0 * w + x0;
    const top = data[i] + (data[i + 1] - data[i]) * tx;
    const bottom = data[i + w] + (data[i + w + 1] - data[i + w]) * tx;
    const gap = Math.hypot(fx - cx, fy - cy);
    return (top + (bottom - top) * ty + gap) / scale;
  };
}
