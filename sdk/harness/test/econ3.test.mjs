import test from 'node:test';
import assert from 'node:assert/strict';
import { cap, admit, clockPaused } from '../econ3.mjs';
import { ECON } from './fixture.mjs';
import { prng } from './prng.mjs';

test('page self-test values: cap 9400, admit at the cap, refuse one over', () => {
  assert.equal(cap(ECON.params), 9400n);
  assert.equal(admit(ECON.params, 0, 9400).admit, true);
  assert.equal(admit(ECON.params, 0, 9401).admit, false);
});
test('integer cap never exceeds the real-valued page formula (100k random params)', () => {
  const r = prng(3);
  for (let i = 0; i < 100000; i++) {
    const p = { BS: Math.floor(r() * 1e6), BC: Math.floor(r() * 1e5), e3: Math.floor(r() * 1e4), e4Bps: Math.floor(r() * 10000), gammaBps: 1 + Math.floor(r() * 10000) };
    const real = p.BS - (p.e3 + (p.e4Bps / 1e4) * p.BC) / (p.gammaBps / 1e4);
    assert.ok(Number(cap(p)) <= real + 1e-6);
    assert.ok(Number(cap(p)) > real - 1.000001);
  }
});
test('paused clock and bad input fail closed', () => {
  assert.equal(clockPaused({ dCensor: 12, margin: 12 }), true);
  assert.equal(clockPaused({ dCensor: 11, margin: 12 }), false);
  assert.equal(clockPaused({ dCensor: 0.5, margin: 12 }), true);
  assert.equal(admit(ECON.params, 0, -1).admit, false);
  assert.equal(admit(ECON.params, 0, 1.5).admit, false);
  assert.throws(() => cap({ ...ECON.params, gammaBps: 0 }));
});
