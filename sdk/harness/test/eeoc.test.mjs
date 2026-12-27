import test from 'node:test';
import assert from 'node:assert/strict';
import { breaker, width } from '../eeoc.mjs';
import { toNumber } from '../fixed.mjs';
import { prng } from './prng.mjs';

// Float copy of the Control page's mo/Hn, used only as a cross-check.
function pageHn(v, n, beta, a) {
  const i = Math.max(2, n), o = (Math.log(Math.log(2 * i)) + 0.72 * Math.log(10.4 / beta)) / i;
  const s = 1.7 * 0.3 * Math.sqrt(Math.max(o, 0)), lo = Math.max(0, v - s), hi = v + s;
  return hi < a ? 'OPEN' : lo < 0.8 && lo <= a && a <= hi ? 'REVIEW' : 'CLOSED';
}

test('agrees with the page formula on 200k random points away from the boundary', () => {
  const r = prng(5); let checked = 0, nearBoundary = 0;
  for (let i = 0; i < 200000; i++) {
    const airBps = Math.floor(r() * 16000), n = Math.floor(r() * 5000), betaBps = 1 + Math.floor(r() * 9998), floorBps = Math.floor(5000 + r() * 7000);
    const b = breaker({ airBps, n, betaBps, floorBps });
    const s = toNumber(width(n, betaBps)), v = airBps / 1e4, a = floorBps / 1e4;
    const dist = Math.min(Math.abs(v + s - a), Math.abs(v - s - a), Math.abs(v - s - 0.8));
    if (dist < 1e-9) { nearBoundary++; continue; }
    assert.equal(b.state, pageHn(v, n, betaBps / 1e4, a)); checked++;
  }
  assert.ok(checked > 199000, `checked ${checked}, near boundary ${nearBoundary}`);
});
test('AIR 1.02 at n=400 stays CLOSED; a low AIR opens the breaker', () => {
  assert.equal(breaker({ airBps: 10200, n: 400, betaBps: 500 }).state, 'CLOSED');
  assert.equal(breaker({ airBps: 7000, n: 4000, betaBps: 500 }).state, 'OPEN');
});
test('bad input opens the breaker (fail closed)', () => {
  assert.equal(breaker({ airBps: -1, n: 10, betaBps: 500 }).state, 'OPEN');
  assert.equal(breaker({ airBps: 10000, n: 10, betaBps: 0 }).state, 'OPEN');
  assert.equal(breaker({ airBps: 10000, n: 1.5, betaBps: 500 }).state, 'OPEN');
});
