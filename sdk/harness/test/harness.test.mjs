import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { evaluate, runLoop, canon, VERDICT } from '../index.mjs';
import { omega, INF } from '../geofence.mjs';
import { GATEWAYS, ECON, AIR, JURS } from './fixture.mjs';
import { prng, pick } from './prng.mjs';

const state = { gateways: GATEWAYS, econ: ECON, air: AIR };
const randReq = (r) => ({
  sourceJur: pick(r, JURS), dataClass: pick(r, ['ITAR', 'PUBLIC']), requireTEE: r() < 0.3,
  purpose: pick(r, ['EMPLOYMENT_SCORING', 'GENERAL']), minTier: pick(r, ['NANO', 'STANDARD', 'FRONTIER']),
  exposure: Math.floor(r() * 3000),
});

test('safety invariants hold on 100k random requests', () => {
  const r = prng(42);
  for (let i = 0; i < 100000; i++) {
    const s = { ...state, gateways: GATEWAYS.map((g) => ({ ...g, locked: r() < 0.15 })), air: { ...AIR, airBps: Math.floor(6000 + r() * 6000), n: Math.floor(r() * 2000) }, econ: { ...ECON, Vopen: Math.floor(r() * 9400), dCensor: Math.floor(r() * 14) } };
    const req = randReq(r);
    const out = evaluate(req, s);
    if (out.verdict !== VERDICT.ROUTE) continue;
    const gw = s.gateways.find((g) => g.id === out.gateway);
    assert.notEqual(omega(req, gw).omega, INF, 'routed to an INF gateway');
    assert.ok(s.econ.Vopen + req.exposure <= 9400, 'routed over the UM-ECON-3 cap');
    assert.ok(s.econ.dCensor < s.econ.margin, 'routed while the clock was paused');
    if (req.dataClass === 'ITAR') assert.equal(gw.jur, 'US-VA');
    if (req.purpose === 'EMPLOYMENT_SCORING') assert.notEqual(out.code, 'EEOC_BREAKER_OPEN');
  }
});
test('same events give byte-identical results (determinism)', () => {
  const r1 = prng(9), r2 = prng(9);
  const e1 = Array.from({ length: 2000 }, () => randReq(r1)), e2 = Array.from({ length: 2000 }, () => randReq(r2));
  assert.equal(canon(runLoop(e1, state)), canon(runLoop(e2, state)));
});
test('loop never lets Vopen pass the cap', () => {
  const r = prng(1); const ev = Array.from({ length: 500 }, () => ({ ...randReq(r), purpose: 'GENERAL', dataClass: 'PUBLIC', requireTEE: false }));
  const { state: end } = runLoop(ev, state);
  assert.ok(end.econ.Vopen <= 9400);
});
test('a throwing input fails closed to HOLD', () => {
  const bad = { gateways: null, econ: ECON, air: AIR };
  assert.equal(evaluate(randReq(prng(2)), bad).verdict, VERDICT.HOLD);
});
test('guard code is model-independent: no model, network, clock or randomness', () => {
  const dir = new URL('..', import.meta.url);
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.mjs') && x !== 'bench.mjs')) {
    const src = readFileSync(new URL(f, dir), 'utf8');
    for (const bad of ['fetch(', 'Math.random', 'Date.now', 'new Date', 'XMLHttpRequest', 'WebSocket', 'process.env', 'Math.log', 'Math.sqrt', 'Math.pow'])
      assert.ok(!src.includes(bad), `${f} uses ${bad}`);
    for (const m of src.matchAll(/from '([^']+)'/g)) assert.ok(m[1].startsWith('./'), `${f} imports ${m[1]}`);
  }
});
