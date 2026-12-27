// LayerCast [R3]: keep linear-layer weights in BF16, upcast each weight to FP32
// just before its matmul, and compute in FP32. This file is a CPU numeric model
// of the three modes, used to measure memory and order sensitivity. It is not a
// GPU kernel and not a deployment.
const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);

// FP32 -> BF16 with round-to-nearest-even; NaN stays NaN.
export function toBf16Bits(x) {
  f32[0] = x; const b = u32[0];
  if ((b & 0x7f800000) === 0x7f800000 && (b & 0x007fffff)) return (b >>> 16) | 0x40;
  return ((b + 0x7fff + ((b >>> 16) & 1)) >>> 16) & 0xffff;
}
export function fromBf16Bits(h) { u32[0] = (h & 0xffff) << 16; return f32[0]; }
export const roundBf16 = (x) => fromBf16Bits(toBf16Bits(x));

export function packBf16(w) { const o = new Uint16Array(w.length); for (let i = 0; i < w.length; i++) o[i] = toBf16Bits(w[i]); return o; }

// y = W x with W rows x cols, summed in `splits` chunks (a stand-in for split-K
// or a different tensor-parallel size): each chunk is summed, then the chunks.
// mode: 'fp32' (W fp32), 'bf16' (W, x and y rounded to bf16, fp32 accumulate),
//       'layercast' (W stored bf16, upcast to fp32 per layer, fp32 everywhere else)
export function matvec(mode, W, rows, cols, x, splits = 1) {
  const fr = Math.fround, y = new Float32Array(rows), step = Math.ceil(cols / splits);
  const xin = mode === 'bf16' ? Float32Array.from(x, roundBf16) : x;
  // JIT upcast for LayerCast: one layer's weights become fp32 only for this call.
  const w = mode === 'fp32' ? W : Float32Array.from(W, (h) => fromBf16Bits(h));
  for (let r = 0; r < rows; r++) {
    let total = 0;
    for (let s = 0; s < cols; s += step) {
      let part = 0; const end = Math.min(cols, s + step), base = r * cols;
      for (let c = s; c < end; c++) part = fr(part + fr(w[base + c] * xin[c]));
      total = fr(total + part);
    }
    y[r] = mode === 'bf16' ? roundBf16(total) : total;
  }
  return y;
}

export const weightBytes = (mode, n) => (mode === 'fp32' ? 4 : 2) * n;

export function cosine(a, b) {
  let d = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return d / Math.sqrt(na * nb);
}
export function argmax(v) { let k = 0; for (let i = 1; i < v.length; i++) if (v[i] > v[k]) k = i; return k; }
