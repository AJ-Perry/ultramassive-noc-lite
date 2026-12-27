// SIMULATED SANDBOX: detection power vs contamination and sample size,
// and the false-trip rate on clean checkpoints. No real model is involved.
import { radioactivitySignal } from './index.mjs';
import { prng, sample } from './test/sim.mjs';
const KEY = 'bench-key', r = prng(99), reps = 100;
const out = { label: 'SIMULATED SANDBOX', zStar: 4, gamma: 0.25, reps, rows: [] };
for (const n of [2000, 4000, 16000]) for (const eps of [0, 0.01, 0.03, 0.05, 0.1]) {
  let trips = 0;
  for (let i = 0; i < reps; i++) if (radioactivitySignal(KEY, sample(r, KEY, n, eps)).tripped) trips++;
  out.rows.push({ sampledTokens: n, eps, tripRate: trips / reps });
}
console.log(JSON.stringify(out, null, 2));
