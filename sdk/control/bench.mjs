// SIMULATED SANDBOX benchmark: offline evidence-chain verification speed in the NOC.
import { readFileSync } from 'node:fs';
import { canonical, sha256, verifyChain } from './index.mjs';
const fix = JSON.parse(readFileSync(new URL('./test/fixture-envelopes.json', import.meta.url), 'utf8'));
const n = 20000, envs = []; let prev = '0'.repeat(64);
for (let i = 0; i < n; i++) {
  const { hash, ...b } = structuredClone(fix[i % fix.length]);
  b.seq = i + 1; b.prev_hash = prev; b.event.time = 1798400000000 + i;
  const e = { ...b, hash: sha256(canonical(b)) }; envs.push(e); prev = e.hash;
}
const t0 = process.hrtime.bigint(); const r = verifyChain(envs); const ms = Number(process.hrtime.bigint() - t0) / 1e6;
console.log(JSON.stringify({ label: 'SIMULATED SANDBOX', envelopes: n, ok: r.ok, ms: +ms.toFixed(1), perSecond: Math.round(n / (ms / 1000)) }, null, 2));
