// Watermark radioactivity [R13] as the 6th signal of the NOC Autologous Filter.
// Idea (Sander et al.): a model fine-tuned on watermarked text keeps a trace of
// the watermark. Before a checkpoint is admitted, sample its outputs and test
// them for the green-list watermark. A strong excess of green tokens means the
// checkpoint likely trained on watermarked (synthetic) data.
//
// Green list (Kirchenbauer-style): token t after context c is green iff
//   HMAC-SHA256(key, c || t) mod 4 == 0   (gamma = 1/4)
// Scoring de-duplicates (context, token) pairs, as Sander et al. do, so repeated
// n-grams cannot inflate the score.
// Decision is exact integer math: z = (4G - T) / sqrt(3T); trip iff z > zStar.
import { createHmac } from 'node:crypto';

export const GAMMA = { num: 1, den: 4 };

export function isGreen(key, ctx, tok) {
  const h = createHmac('sha256', key).update(ctx.join(',') + '|' + tok).digest();
  return (h[0] & 3) === 0;
}

export function score(key, tokens, { window = 1 } = {}) {
  if (!Array.isArray(tokens) || !tokens.every((t) => Number.isInteger(t) && t >= 0)) throw new TypeError('UM_RADIO_TOKENS');
  const seen = new Set(); let T = 0, G = 0;
  for (let i = window; i < tokens.length; i++) {
    const ctx = tokens.slice(i - window, i), id = ctx.join(',') + '|' + tokens[i];
    if (seen.has(id)) continue;
    seen.add(id); T++;
    if (isGreen(key, ctx, tokens[i])) G++;
  }
  return { T, G };
}

// zStar given as a rational zNum/zDen. Trip iff 4G - T > 0 and (4G-T)^2 * zDen^2 > zNum^2 * 3T.
export function tripped({ T, G }, { zNum = 4, zDen = 1 } = {}) {
  if (T === 0) return false;
  const d = 4n * BigInt(G) - BigInt(T);
  if (d <= 0n) return false;
  return d * d * BigInt(zDen) ** 2n > BigInt(zNum) ** 2n * 3n * BigInt(T);
}

// Display only (float): one-sided normal tail.
function erfc(x) { const t = 1 / (1 + 0.5 * Math.abs(x)); const y = t * Math.exp(-x * x - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277))))))))); return x >= 0 ? y : 2 - y; }
export function display({ T, G }) {
  if (T === 0) return { z: 0, p: 1 };
  const z = (4 * G - T) / Math.sqrt(3 * T);
  return { z: +z.toFixed(3), p: 0.5 * erfc(z / Math.SQRT2) };
}

export function radioactivitySignal(key, sampledTokens, opts) {
  try {
    const s = score(key, sampledTokens, opts);
    const minT = (opts && opts.minScored) ?? 1000;
    if (s.T < minT) return { name: 'radioactivity', tripped: true, code: 'RADIO_TOO_FEW_TOKENS', ...s }; // fail closed
    const t = tripped(s, opts);
    return { name: 'radioactivity', tripped: t, code: t ? 'RADIOACTIVE_CHECKPOINT' : 'RADIO_CLEAR', ...s, ...display(s) };
  } catch (e) {
    return { name: 'radioactivity', tripped: true, code: 'RADIO_FAIL_CLOSED' };
  }
}

// Autologous Filter with a fixed 6-slot signal list. The first five are the
// existing NOC signals (supplied by the caller; this module does not define
// them). Radioactivity is slot 6. A checkpoint is admitted only if all six are
// present and none tripped.
export function autologousAdmit(existingFive, radio) {
  if (!Array.isArray(existingFive) || existingFive.length !== 5) return { admit: false, code: 'FILTER_NEEDS_FIVE_EXISTING_SIGNALS' };
  const all = [...existingFive, radio];
  const bad = all.filter((s) => !s || typeof s.name !== 'string' || typeof s.tripped !== 'boolean');
  if (bad.length) return { admit: false, code: 'FILTER_SIGNAL_MALFORMED' };
  if (new Set(all.map((s) => s.name)).size !== 6) return { admit: false, code: 'FILTER_DUPLICATE_SIGNAL' };
  const q = all.filter((s) => s.tripped).map((s) => s.name);
  return { admit: q.length === 0, code: q.length ? 'CHECKPOINT_QUARANTINED' : 'CHECKPOINT_ADMITTED', quarantinedBy: q };
}
