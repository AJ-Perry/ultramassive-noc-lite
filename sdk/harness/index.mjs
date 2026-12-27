// The Harness [R14]: deterministic guard loop that never calls a model.
// Order is fixed: Omega_geo -> UM-ECON-3 -> EEOC breaker -> tier choice.
// Any error, missing field or unknown state yields HOLD (fail closed).
import { admissible } from './geofence.mjs';
import { admit, clockPaused } from './econ3.mjs';
import { breaker } from './eeoc.mjs';

export const VERDICT = Object.freeze({ ROUTE: 'ROUTE', HOLD: 'HOLD', QUARANTINE: 'QUARANTINE' });
const TIER_RANK = { NANO: 0, STANDARD: 1, FRONTIER: 2 };

function canon(x) {
  if (typeof x === 'bigint') return JSON.stringify(x.toString());
  if (Array.isArray(x)) return '[' + x.map(canon).join(',') + ']';
  if (x && typeof x === 'object') return '{' + Object.keys(x).sort().map((k) => JSON.stringify(k) + ':' + canon(x[k])).join(',') + '}';
  return JSON.stringify(x === undefined ? null : x);
}
export { canon };

export function evaluate(req, state, policy = {}) {
  try {
    const trace = [];
    // 1. Omega_geo
    const ok = admissible(req, state.gateways, policy.geo);
    trace.push({ gate: 'OMEGA_GEO', admissible: ok.map((g) => g.id).sort() });
    if (ok.length === 0) return { verdict: VERDICT.HOLD, code: 'BOUNDARY_BREACH_PREVENTED', trace };
    // 2. UM-ECON-3
    if (clockPaused(state.econ)) return { verdict: VERDICT.HOLD, code: 'CLOCK_PAUSED_LIVENESS_GUARD', trace };
    const e = admit(state.econ.params, state.econ.Vopen, req.exposure);
    trace.push({ gate: 'UM_ECON_3', admit: e.admit, cap: e.cap });
    if (!e.admit) return { verdict: VERDICT.HOLD, code: e.code, trace };
    // 3. EEOC breaker, only for scoring of people
    if (req.purpose === 'EMPLOYMENT_SCORING') {
      const b = breaker(state.air);
      trace.push({ gate: 'EEOC', state: b.state });
      if (b.state === 'OPEN') return { verdict: VERDICT.QUARANTINE, code: b.code, trace };
      if (b.state !== 'CLOSED') return { verdict: VERDICT.HOLD, code: b.code, trace };
    }
    // 4. Lowest-cost capable tier among admissible gateways; ties by id.
    const need = TIER_RANK[req.minTier];
    if (need === undefined) return { verdict: VERDICT.HOLD, code: 'UNKNOWN_TIER', trace };
    const cand = ok.filter((g) => TIER_RANK[g.tier] !== undefined && TIER_RANK[g.tier] >= need)
      .sort((a, b) => TIER_RANK[a.tier] - TIER_RANK[b.tier] || (a.costMilli - b.costMilli) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    if (cand.length === 0) return { verdict: VERDICT.HOLD, code: 'NO_CAPABLE_GATEWAY', trace };
    return { verdict: VERDICT.ROUTE, code: 'ROUTE', gateway: cand[0].id, tier: cand[0].tier, trace };
  } catch (err) {
    return { verdict: VERDICT.HOLD, code: 'HARNESS_FAIL_CLOSED', error: String(err && err.message) };
  }
}

// The loop: a pure fold over events. ROUTE adds the exposure to Vopen.
export function runLoop(events, state0, policy) {
  let state = structuredClone(state0);
  const out = [];
  for (const req of events) {
    const r = evaluate(req, state, policy);
    if (r.verdict === VERDICT.ROUTE) state = { ...state, econ: { ...state.econ, Vopen: state.econ.Vopen + req.exposure } };
    out.push(r);
  }
  return { results: out, state };
}
