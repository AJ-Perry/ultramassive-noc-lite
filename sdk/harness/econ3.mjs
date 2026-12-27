// UM-ECON-3 admission at the cap, integer form.
// Page formula (Control site, ot/On/fo): cap = BS - (e3 + e4*BC)/gamma,
// admit iff Vopen + v <= cap, clock paused iff dCensor >= margin.
// Here amounts are integer milli-APX and e4, gamma are integer bps, so the cap
// is exact. The deduction is rounded UP, which can only make the cap stricter.
const ceilDiv = (a, b) => (a + b - 1n) / b;

export function cap({ BS, BC, e3, e4Bps, gammaBps }) {
  for (const [k, v] of Object.entries({ BS, BC, e3, e4Bps, gammaBps }))
    if (!Number.isInteger(v) || v < 0) throw new TypeError('UM_ECON3_' + k);
  if (gammaBps === 0) throw new RangeError('UM_ECON3_GAMMA_ZERO');
  // (e3 + e4*BC) / gamma with e4,gamma in bps: (e3*1e4 + e4Bps*BC) / gammaBps
  const deduction = ceilDiv(BigInt(e3) * 10000n + BigInt(e4Bps) * BigInt(BC), BigInt(gammaBps));
  return BigInt(BS) - deduction;
}

export function admit(params, Vopen, v) {
  if (!Number.isInteger(Vopen) || !Number.isInteger(v) || v < 0) return { admit: false, code: 'UM_ECON3_INPUT' };
  const c = cap(params);
  const ok = BigInt(Vopen) + BigInt(v) <= c;
  return { admit: ok, cap: c, code: ok ? 'ADMITTING' : 'UNDERCOLLATERALIZED_EXPOSURE_BLOCKED' };
}

export const clockPaused = ({ dCensor, margin }) => {
  if (!Number.isInteger(dCensor) || !Number.isInteger(margin)) return true; // fail closed
  return dCensor >= margin;
};
