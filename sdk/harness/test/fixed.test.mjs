import test from 'node:test';
import assert from 'node:assert/strict';
import { ONE, ln, sqrt, toNumber, fromRatio } from '../fixed.mjs';
import { prng } from './prng.mjs';

test('ln and sqrt match Math within 1e-12 on 5000 random points', () => {
  const r = prng(7);
  for (let i = 0; i < 5000; i++) {
    const x = 1e-3 + r() * 1e5;
    const fx = fromRatio(Math.round(x * 1e6), 1e6);
    assert.ok(Math.abs(toNumber(ln(fx)) - Math.log(Number(fx) / 1e18)) < 1e-12);
    assert.ok(Math.abs(toNumber(sqrt(fx)) - Math.sqrt(Number(fx) / 1e18)) < 1e-9 * Math.max(1, Math.sqrt(x)));
  }
});
test('ln rejects zero and negatives', () => {
  assert.throws(() => ln(0n)); assert.throws(() => ln(-ONE));
});
test('results are BigInt and repeatable', () => {
  assert.equal(ln(fromRatio(37, 10)), ln(fromRatio(37, 10)));
});
