import test from 'node:test';
import assert from 'node:assert/strict';
import { calibrate, pValue, escalate, guardCommit, minAlphaBps, scoreFromPiN } from '../index.mjs';
import { prng, score } from './prng.mjs';

const POL = { alphaBps: 500, hitlAlphaBps: 100 };

test('p-value is exact and bounded', () => {
  const cal = calibrate([10, 20, 30, 40]);
  assert.deepEqual(pValue(cal, 25), { num: 3, den: 5 });
  assert.deepEqual(pValue(cal, 50), { num: 1, den: 5 });
  assert.deepEqual(pValue(cal, 0), { num: 5, den: 5 });
});
test('calibration digest ignores order but not content', () => {
  assert.equal(calibrate([3, 1, 2]).digest, calibrate([1, 2, 3]).digest);
  assert.notEqual(calibrate([1, 2, 3]).digest, calibrate([1, 2, 4]).digest);
});
test('validity: in-distribution escalation rate stays near or below alpha (2000 trials)', () => {
  const r = prng(17); let flagged = 0, total = 0;
  for (let t = 0; t < 2000; t++) {
    const cal = calibrate(Array.from({ length: 199 }, () => score(r)));
    const e = escalate(cal, score(r), 'NANO', POL); total++;
    if (e.code !== 'IN_DISTRIBUTION') flagged++;
  }
  const rate = flagged / total; // nominal 0.05; allow sampling noise (3 sd ~ 0.015)
  assert.ok(rate <= 0.065, `rate ${rate}`);
});
test('a clear outlier is escalated, and the worst ones go to HITL', () => {
  const r = prng(4); const cal = calibrate(Array.from({ length: 999 }, () => score(r)));
  assert.equal(escalate(cal, 10000, 'NANO', POL).tier, 'HITL');
  const f = escalate(cal, Math.max(...cal.sorted) - 1, 'STANDARD', { alphaBps: 500, hitlAlphaBps: 1 });
  assert.equal(f.tier, 'FRONTIER');
});
test('escalation never lowers a tier', () => {
  const r = prng(8); const cal = calibrate(Array.from({ length: 99 }, () => score(r)));
  const T = ['NANO', 'STANDARD', 'FRONTIER', 'HITL'];
  for (let i = 0; i < 20000; i++) {
    const t = T[i % 4]; const e = escalate(cal, score(r, r() * 3000), t, POL);
    assert.ok(T.indexOf(e.tier) >= T.indexOf(t));
  }
});
test('fail closed: bad policy, alpha below minimum, bad score, unknown tier', () => {
  const cal = calibrate([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.equal(minAlphaBps(cal), 1000);
  assert.equal(escalate(cal, 5, 'NANO', POL).code, 'UM_SCONU_ALPHA_BELOW_MIN');
  assert.equal(escalate(cal, 5, 'NANO', { alphaBps: 100, hitlAlphaBps: 500 }).tier, 'HITL');
  assert.equal(escalate(cal, -1, 'NANO', { alphaBps: 2000, hitlAlphaBps: 1000 }).tier, 'HITL');
  assert.equal(escalate(cal, 5, 'MEGA', { alphaBps: 2000, hitlAlphaBps: 1000 }).tier, 'HITL');
});
test('pre-commit guard blocks HITL without an approval and records the calibration digest', () => {
  const cal = calibrate(Array.from({ length: 199 }, (_, i) => i));
  const g = guardCommit({ edgeId: 'e1', tier: 'NANO' }, cal, 100000, POL);
  assert.equal(g.commit, false); assert.equal(g.edge.conformal.calDigest, cal.digest);
  assert.equal(guardCommit({ edgeId: 'e1', tier: 'NANO', hitlApproval: { by: 'reviewer' } }, cal, 100000, POL).commit, true);
  assert.equal(guardCommit({ edgeId: 'e2', tier: 'NANO' }, cal, 50, POL).commit, true);
});
test('Π/N adapter rejects malformed bands', () => {
  assert.equal(scoreFromPiN({ nBps: 2000, piBps: 9000 }), 7000);
  assert.throws(() => scoreFromPiN({ nBps: 9000, piBps: 2000 }));
});
