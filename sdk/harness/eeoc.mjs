// J.U.L.E.S. EEOC breaker on the adverse-impact ratio (AIR).
// Mirrors the Control page's sequence (functions mo/Hn):
//   n' = max(2, n), s = 1.7 * sigma * sqrt(max(0, (ln ln(2n') + 0.72 ln(10.4/beta)) / n'))
//   OPEN   if AIR + s < floor
//   REVIEW if AIR - s < 0.80 and AIR - s <= floor <= AIR + s
//   CLOSED otherwise
// sigma = 0.30 as the page states. All math is fixed-point BigInt.
// The formula is the page's own; it is reproduced here, not independently proven.
import { ONE, fromBps, fromInt, fromRatio, mul, div, sqrt, ln } from './fixed.mjs';

const SIGMA = fromRatio(3, 10);
const K17 = fromRatio(17, 10);
const K072 = fromRatio(72, 100);
const C104 = fromRatio(104, 10);
const FOUR_FIFTHS = fromRatio(8, 10);

export function width(n, betaBps) {
  if (!Number.isInteger(n) || n < 0) throw new TypeError('UM_EEOC_N');
  if (!Number.isInteger(betaBps) || betaBps <= 0 || betaBps >= 10000) throw new TypeError('UM_EEOC_BETA');
  const np = fromInt(Math.max(2, n));
  const beta = fromBps(betaBps);
  let o = div(ln(ln(2n * np)) + mul(K072, ln(div(C104, beta))), np);
  if (o < 0n) o = 0n;
  return mul(mul(K17, SIGMA), sqrt(o));
}

export function breaker({ airBps, n, betaBps, floorBps = 10000 }) {
  if (!Number.isInteger(airBps) || airBps < 0) return { state: 'OPEN', code: 'UM_EEOC_INPUT' };
  if (!Number.isInteger(floorBps) || floorBps < 0) return { state: 'OPEN', code: 'UM_EEOC_INPUT' };
  let s;
  try { s = width(n, betaBps); } catch { return { state: 'OPEN', code: 'UM_EEOC_INPUT' }; }
  const v = fromBps(airBps), floor = fromBps(floorBps);
  const lo = v - s < 0n ? 0n : v - s, hi = v + s;
  let state = 'CLOSED';
  if (hi < floor) state = 'OPEN';
  else if (lo < FOUR_FIFTHS && lo <= floor && floor <= hi) state = 'REVIEW';
  return { state, code: state === 'OPEN' ? 'EEOC_BREAKER_OPEN' : state === 'REVIEW' ? 'EEOC_REVIEW_HOLD' : 'EEOC_OK', lo, hi };
}
export { ONE };
