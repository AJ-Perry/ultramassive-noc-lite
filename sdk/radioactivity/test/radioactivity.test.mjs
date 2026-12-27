import test from 'node:test';
import assert from 'node:assert/strict';
import { score, tripped, radioactivitySignal, autologousAdmit, display } from '../index.mjs';
import { prng, sample } from './sim.mjs';

const KEY = 'test-key-not-a-secret';
const FIVE = ['s1', 's2', 's3', 's4', 's5'].map((name) => ({ name, tripped: false }));

test('clean output does not trip at z* = 4 (200 checkpoints)', () => {
  const r = prng(1); let trips = 0;
  for (let i = 0; i < 200; i++) if (radioactivitySignal(KEY, sample(r, KEY, 2000, 0)).tripped) trips++;
  assert.equal(trips, 0);
});
test('a contaminated checkpoint (eps = 10%) trips', () => {
  const r = prng(2);
  const s = radioactivitySignal(KEY, sample(r, KEY, 4000, 0.10));
  assert.equal(s.tripped, true); assert.equal(s.code, 'RADIOACTIVE_CHECKPOINT');
});
test('de-duplication: repeating one n-gram cannot fake a signal', () => {
  const s = score(KEY, Array.from({ length: 5000 }, (_, i) => (i % 2 ? 7 : 9)));
  assert.ok(s.T <= 2);
});
test('integer decision agrees with the float z on 5000 random counts', () => {
  const r = prng(3);
  for (let i = 0; i < 5000; i++) {
    const T = 1 + Math.floor(r() * 100000), G = Math.floor(r() * T);
    const z = display({ T, G }).z;
    if (Math.abs(z - 4) > 0.01) assert.equal(tripped({ T, G }), z > 4);
  }
});
test('fail closed: too few tokens, bad tokens', () => {
  assert.equal(radioactivitySignal(KEY, [1, 2, 3]).tripped, true);
  assert.equal(radioactivitySignal(KEY, [1, -2, 3]).code, 'RADIO_FAIL_CLOSED');
});
test('filter needs all six signals and quarantines on any trip', () => {
  const clear = { name: 'radioactivity', tripped: false };
  assert.equal(autologousAdmit(FIVE, clear).admit, true);
  assert.equal(autologousAdmit(FIVE.slice(0, 4), clear).admit, false);
  assert.equal(autologousAdmit(FIVE, { name: 'radioactivity', tripped: true }).code, 'CHECKPOINT_QUARANTINED');
  assert.equal(autologousAdmit(FIVE, { name: 's1', tripped: false }).code, 'FILTER_DUPLICATE_SIGNAL');
  assert.equal(autologousAdmit(FIVE, null).admit, false);
});
