// Simulated checkpoint outputs. eps = share of positions where the sampled token
// is pulled onto the green list (a stand-in for learned watermark bias).
import { isGreen } from '../index.mjs';
export function prng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function sample(r, key, n, eps, V = 32000) {
  const out = [Math.floor(r() * V)];
  for (let i = 1; i < n; i++) {
    let t = Math.floor(r() * V);
    if (r() < eps) { let k = 0; while (!isGreen(key, [out[i - 1]], t) && k++ < 64) t = Math.floor(r() * V); }
    out.push(t);
  }
  return out;
}
