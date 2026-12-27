// Throughput of the guard loop on this machine's CPU. SIMULATED SANDBOX:
// a synthetic 12-gateway fixture, not the fleet. Prints JSON.
import { runLoop } from './index.mjs';
import { GATEWAYS, ECON, AIR, JURS } from './test/fixture.mjs';
import { prng, pick } from './test/prng.mjs';
const r = prng(123), N = 50000;
const ev = Array.from({ length: N }, () => ({ sourceJur: pick(r, JURS), dataClass: pick(r, ['ITAR', 'PUBLIC']), requireTEE: r() < 0.3, purpose: pick(r, ['EMPLOYMENT_SCORING', 'GENERAL']), minTier: pick(r, ['NANO', 'STANDARD', 'FRONTIER']), exposure: 0 }));
const t0 = process.hrtime.bigint();
const { results } = runLoop(ev, { gateways: GATEWAYS, econ: ECON, air: AIR });
const ns = Number(process.hrtime.bigint() - t0);
const counts = results.reduce((a, x) => ((a[x.code] = (a[x.code] || 0) + 1), a), {});
console.log(JSON.stringify({ label: 'SIMULATED SANDBOX', node: process.version, decisions: N, totalMs: +(ns / 1e6).toFixed(1), usPerDecision: +(ns / N / 1e3).toFixed(2), counts }, null, 2));
