export function prng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// Synthetic "uncertainty" score in bps: sum of k uniforms, shifted.
export const score = (r, shift = 0, k = 4) => Math.min(10000, Math.max(0, Math.round(((Array.from({ length: k }, r).reduce((a, b) => a + b, 0) / k) * 6000) + shift)));
