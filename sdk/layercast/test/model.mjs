import { matvec, packBf16 } from '../index.mjs';
export function prng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
// Toy MLP: L hidden layers of width d with ReLU, then a vocab-V head.
export function makeModel(seed, d = 128, L = 3, V = 1024) {
  const r = prng(seed), mk = (rows, cols) => Float32Array.from({ length: rows * cols }, () => gauss(r) / Math.sqrt(cols));
  const layers = Array.from({ length: L }, () => ({ rows: d, cols: d, w32: mk(d, d) })).concat([{ rows: V, cols: d, w32: mk(V, d) }]);
  for (const l of layers) l.w16 = packBf16(l.w32);
  return { d, layers };
}
export function forward(model, mode, x, splits) {
  let h = x;
  model.layers.forEach((l, i) => {
    h = matvec(mode, mode === 'fp32' ? l.w32 : l.w16, l.rows, l.cols, h, splits);
    if (i < model.layers.length - 1) h = h.map((v) => (v > 0 ? v : 0));
  });
  return h;
}
// fp64 reference using the fp32 weights.
export function forward64(model, x) {
  let h = Array.from(x);
  model.layers.forEach((l, i) => {
    const y = new Array(l.rows).fill(0);
    for (let r = 0; r < l.rows; r++) for (let c = 0; c < l.cols; c++) y[r] += l.w32[r * l.cols + c] * h[c];
    h = i < model.layers.length - 1 ? y.map((v) => (v > 0 ? v : 0)) : y;
  });
  return h;
}
export const randInput = (r, d) => Float32Array.from({ length: d }, () => Math.fround(gauss(r)));
