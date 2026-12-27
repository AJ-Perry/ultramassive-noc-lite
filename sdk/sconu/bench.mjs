// SIMULATED SANDBOX benchmark on synthetic scores. Measures the in-distribution
// escalation rate (should be <= alpha) and the outlier detection rate under shift.
import { calibrate, escalate } from './index.mjs';
import { prng, score } from './test/prng.mjs';
const POL = { alphaBps: 500, hitlAlphaBps: 100 };
const r = prng(2027), trials = 20000, n = 499;
let cal = null;
const out = { label: 'SIMULATED SANDBOX', alpha: 0.05, hitlAlpha: 0.01, calibrationSize: n, trials, rows: [] };
for (const shift of [0, 500, 1000, 2000, 3000]) {
  let fr = 0, hitl = 0;
  for (let t = 0; t < trials; t++) {
    if (t % 100 === 0 || !cal) cal = calibrate(Array.from({ length: n }, () => score(r)));
    const e = escalate(cal, score(r, shift), 'NANO', POL);
    if (e.code === 'OOD_FRONTIER') fr++; if (e.code === 'OOD_HITL') hitl++;
  }
  out.rows.push({ shiftBps: shift, escalatedRate: +((fr + hitl) / trials).toFixed(4), hitlRate: +(hitl / trials).toFixed(4) });
}
console.log(JSON.stringify(out, null, 2));
