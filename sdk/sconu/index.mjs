// SConU [R11]: conformal p-values that flag uncertainty outliers before commit.
// Scores are integer bps (higher = less conforming). p-values are exact rationals.
//   p(s) = (1 + #{c in cal : c >= s}) / (n + 1)
// Under exchangeability P(p <= alpha) <= alpha for an in-distribution request,
// so a request with p <= alpha is treated as out of distribution and escalated.
import { createHash } from 'node:crypto';

const isScore = (x) => Number.isInteger(x) && x >= 0 && x <= 1_000_000;

export function calibrate(scores) {
  if (!Array.isArray(scores) || scores.length === 0 || !scores.every(isScore)) throw new TypeError('UM_SCONU_CAL');
  const sorted = [...scores].sort((a, b) => a - b);
  const digest = createHash('sha256').update('UM-SCONU-CAL-1\n' + sorted.join(',')).digest('hex');
  return Object.freeze({ sorted: Object.freeze(sorted), n: sorted.length, digest });
}

// Count of calibration scores >= s, by binary search.
function countAtLeast(sorted, s) {
  let lo = 0, hi = sorted.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (sorted[m] < s) lo = m + 1; else hi = m; }
  return sorted.length - lo;
}

export function pValue(cal, s) {
  if (!isScore(s)) throw new TypeError('UM_SCONU_SCORE');
  return { num: 1 + countAtLeast(cal.sorted, s), den: cal.n + 1 };
}
export const pBps = (p) => Math.floor((p.num * 10000) / p.den);
const leq = (p, alphaBps) => p.num * 10000 <= alphaBps * p.den; // exact p <= alpha

// The smallest risk level this calibration set can support (SConU's minimum
// manageable risk): below 1/(n+1) no request can ever be flagged.
export const minAlphaBps = (cal) => Math.ceil(10000 / (cal.n + 1));

export const TIERS = ['NANO', 'STANDARD', 'FRONTIER', 'HITL'];

// Escalation rule. hitlAlphaBps < alphaBps.
//   p <= hitlAlpha -> HITL; p <= alpha -> at least FRONTIER; else unchanged.
export function escalate(cal, score, tier, { alphaBps, hitlAlphaBps }) {
  if (!TIERS.includes(tier)) return { tier: 'HITL', code: 'UM_SCONU_TIER_UNKNOWN' };
  if (!(Number.isInteger(alphaBps) && Number.isInteger(hitlAlphaBps) && 0 < hitlAlphaBps && hitlAlphaBps < alphaBps && alphaBps < 10000))
    return { tier: 'HITL', code: 'UM_SCONU_POLICY' };
  if (alphaBps < minAlphaBps(cal)) return { tier: 'HITL', code: 'UM_SCONU_ALPHA_BELOW_MIN' };
  let p;
  try { p = pValue(cal, score); } catch { return { tier: 'HITL', code: 'UM_SCONU_SCORE' }; }
  const rank = TIERS.indexOf(tier);
  if (leq(p, hitlAlphaBps)) return { tier: 'HITL', code: 'OOD_HITL', p, pBps: pBps(p) };
  if (leq(p, alphaBps)) return { tier: TIERS[Math.max(rank, 2)], code: 'OOD_FRONTIER', p, pBps: pBps(p) };
  return { tier, code: 'IN_DISTRIBUTION', p, pBps: pBps(p) };
}

// Pre-commit guard: annotates an edge before it goes to the ledger. A HITL
// escalation blocks the commit unless a human approval is attached.
export function guardCommit(edge, cal, score, policy) {
  const e = escalate(cal, score, edge.tier, policy);
  const annotated = { ...edge, tier: e.tier, conformal: { code: e.code, pBps: e.pBps ?? null, calDigest: cal.digest, n: cal.n } };
  const blocked = e.tier === 'HITL' && !(edge.hitlApproval && typeof edge.hitlApproval.by === 'string');
  return { commit: !blocked, edge: annotated };
}

// Adapter for the A.R.E. Π/N band. ASSUMPTION, needs the owner's yes:
// nonconformity = width of the possibility band, piBps - nBps (wider = less sure).
// The masked calibrator weights are not read or changed.
export function scoreFromPiN({ nBps, piBps }) {
  if (!Number.isInteger(nBps) || !Number.isInteger(piBps) || nBps < 0 || piBps > 10000 || nBps > piBps) throw new TypeError('UM_SCONU_PIN');
  return piBps - nBps;
}
