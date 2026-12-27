import test from 'node:test';
import assert from 'node:assert/strict';
import { omega, admissible, ZERO, INF } from '../geofence.mjs';
import { GATEWAYS, JURS } from './fixture.mjs';
import { prng, pick } from './prng.mjs';

test('Omega_geo only ever takes 0 or INF (200k random cases)', () => {
  const r = prng(11);
  for (let i = 0; i < 200000; i++) {
    const req = { sourceJur: pick(r, [...JURS, 'XX']), dataClass: pick(r, ['ITAR', 'PUBLIC', undefined]), requireTEE: r() < 0.5 };
    const gw = { ...pick(r, GATEWAYS), locked: r() < 0.2 };
    const pol = { lockSource: r() < 0.5, transfers: { 'EU-DE': ['EU-FR'] } };
    const o = omega(req, gw, pol).omega;
    assert.ok(o === ZERO || o === INF);
  }
});
test('EU-DE to US-VA hop is held at the barrier', () => {
  const gw = GATEWAYS.find((g) => g.jur === 'US-VA');
  assert.equal(omega({ sourceJur: 'EU-DE' }, gw).omega, INF);
  assert.equal(omega({ sourceJur: 'EU-DE' }, gw, { lockSource: false, transfers: { 'EU-DE': ['EU-FR'] } }).omega, INF);
});
test('ITAR only lands on US-VA, even with source lock off', () => {
  const ok = admissible({ sourceJur: 'US-VA', dataClass: 'ITAR' }, GATEWAYS, { lockSource: false, transfers: { 'US-VA': JURS } });
  assert.ok(ok.length > 0 && ok.every((g) => g.jur === 'US-VA'));
});
test('TEE filter and lockout', () => {
  assert.ok(admissible({ sourceJur: 'US-VA', requireTEE: true }, GATEWAYS).every((g) => g.tee));
  assert.deepEqual(admissible({ sourceJur: 'US-VA' }, GATEWAYS.map((g) => ({ ...g, locked: true }))), []);
});
test('malformed input fails closed', () => {
  assert.equal(omega(null, GATEWAYS[0]).omega, INF);
  assert.equal(omega({ sourceJur: 'US-VA' }, { id: 1 }).omega, INF);
});
