// Deterministic fixed-point math on BigInt. Only integer operations are used,
// so results are bit-identical on every JS engine (the built-in float log and
// square root are not guaranteed to be). Values are scaled by ONE = 10^18.
export const ONE = 10n ** 18n;

export function fromBps(bps) {
  if (!Number.isInteger(bps)) throw new TypeError('UM_FIXED_BPS');
  return (BigInt(bps) * ONE) / 10000n;
}
export function fromInt(n) {
  if (!Number.isInteger(n)) throw new TypeError('UM_FIXED_INT');
  return BigInt(n) * ONE;
}
export function fromRatio(num, den) {
  return (BigInt(num) * ONE) / BigInt(den);
}
export const mul = (a, b) => (a * b) / ONE;
export const div = (a, b) => {
  if (b === 0n) throw new RangeError('UM_FIXED_DIV0');
  return (a * ONE) / b;
};

// Integer square root (floor) by Newton's method.
function isqrt(n) {
  if (n < 0n) throw new RangeError('UM_FIXED_SQRT_NEG');
  if (n < 2n) return n;
  let x = n, y = (x + 1n) >> 1n;
  while (y < x) { x = y; y = (x + n / x) >> 1n; }
  return x;
}
export const sqrt = (a) => isqrt(a * ONE);

// 2*atanh(t) series for t = (m-1)/(m+1), m in [1,2): |t| <= 1/3.
function lnUnit(m) {
  const t = div(m - ONE, m + ONE);
  const t2 = mul(t, t);
  let term = t, sum = 0n, k = 1n;
  while (term !== 0n) { sum += term / k; term = mul(term, t2); k += 2n; }
  return 2n * sum;
}
// ln 2 = 2*atanh(1/3), same series.
export const LN2 = (() => {
  const t = ONE / 3n, t2 = mul(t, t);
  let term = t, sum = 0n, k = 1n;
  while (term !== 0n) { sum += term / k; term = mul(term, t2); k += 2n; }
  return 2n * sum;
})();

export function ln(a) {
  if (a <= 0n) throw new RangeError('UM_FIXED_LN_DOMAIN');
  let k = 0n, m = a;
  while (m >= 2n * ONE) { m /= 2n; k += 1n; }
  while (m < ONE) { m *= 2n; k -= 1n; }
  return k * LN2 + lnUnit(m);
}
export const toNumber = (a) => Number(a) / 1e18;
