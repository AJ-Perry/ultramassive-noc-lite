// SIMULATED SANDBOX: CPU numeric model, not GPUs and not the gateway fleet.
// For each mode, run the same inputs with 1, 2, 4 and 8 summation splits (a
// stand-in for different tensor-parallel sizes) and count how often the greedy
// token changes and how often any output bit changes.
import { weightBytes, cosine, argmax } from './index.mjs';
import { makeModel, forward, forward64, randInput, prng } from './test/model.mjs';
const N = +(process.argv[2] || 150), SPLITS = [1, 2, 4, 8];
const model = makeModel(2027), r = prng(7), params = model.layers.reduce((a, l) => a + l.rows * l.cols, 0);
const xs = Array.from({ length: N }, () => randInput(r, model.d));
const refs = xs.map((x) => forward64(model, x));
const out = { label: 'SIMULATED SANDBOX (CPU numeric model)', samples: N, splits: SPLITS, params, modes: {} };
for (const mode of ['fp32', 'bf16', 'layercast']) {
  let tokenFlips = 0, bitDiffs = 0, minCos = 1, refAgree = 0, maxRel = 0, maxErr = 0; const t0 = process.hrtime.bigint();
  xs.forEach((x, i) => {
    const ys = SPLITS.map((s) => forward(model, mode, x, s));
    const toks = ys.map(argmax);
    if (new Set(toks).size > 1) tokenFlips++;
    if (ys.some((y) => y.some((v, k) => v !== ys[0][k]))) bitDiffs++;
    minCos = Math.min(minCos, ...ys.map((y) => cosine(y, refs[i])));
    const scale = Math.max(...refs[i].map(Math.abs));
    for (const y of ys) for (let k = 0; k < y.length; k++) {
      maxRel = Math.max(maxRel, Math.abs(y[k] - ys[0][k]) / scale);
      maxErr = Math.max(maxErr, Math.abs(y[k] - refs[i][k]) / scale);
    }
    if (toks[0] === argmax(refs[i])) refAgree++;
  });
  out.modes[mode] = {
    weightBytes: weightBytes(mode, params), tokenChangesAcrossSplits: tokenFlips / N, anyBitChangesAcrossSplits: bitDiffs / N,
    greedyAgreesWithFp64: refAgree / N, maxSplitDivergenceRel: +maxRel.toExponential(3), maxErrorVsFp64Rel: +maxErr.toExponential(3), minCosineToFp64: +minCos.toFixed(6), cpuMs: Math.round(Number(process.hrtime.bigint() - t0) / 1e6),
  };
}
console.log(JSON.stringify(out, null, 2));
