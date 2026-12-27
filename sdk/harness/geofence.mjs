// Omega_geo in {0, INF}. Every gateway gets exactly one of the two values; there
// is no partial cost. INF is a symbol, never a number, so it cannot be summed,
// compared or rounded into a finite cost by mistake.
export const ZERO = 0;
export const INF = Symbol.for('um.omega.inf');

// Rules mirror invariant I2 on the A.R.E. page: gateway lockout, source lock,
// ITAR -> US-VA only, TEE filter. Unknown fields fail closed.
export function omega(req, gw, policy = {}) {
  const reasons = [];
  if (!gw || typeof gw.id !== 'string' || typeof gw.jur !== 'string') return { omega: INF, reasons: ['GATEWAY_MALFORMED'] };
  if (!req || typeof req.sourceJur !== 'string') return { omega: INF, reasons: ['REQUEST_MALFORMED'] };
  const lockSource = policy.lockSource !== false; // default: locked (fail closed)
  if (gw.locked === true) reasons.push('GATEWAY_LOCKED');
  if (lockSource && gw.jur !== req.sourceJur) reasons.push('SOURCE_LOCK');
  if (!lockSource && gw.jur !== req.sourceJur) {
    const allowed = (policy.transfers && policy.transfers[req.sourceJur]) || [];
    if (!allowed.includes(gw.jur)) reasons.push('TRANSFER_NOT_ALLOWED');
  }
  if (req.dataClass === 'ITAR' && gw.jur !== 'US-VA') reasons.push('ITAR_US_VA_ONLY');
  if (req.requireTEE === true && gw.tee !== true) reasons.push('TEE_REQUIRED');
  return { omega: reasons.length ? INF : ZERO, reasons };
}

export function admissible(req, gateways, policy) {
  return gateways
    .map((gw) => ({ gw, ...omega(req, gw, policy) }))
    .filter((r) => r.omega === ZERO)
    .map((r) => r.gw);
}
