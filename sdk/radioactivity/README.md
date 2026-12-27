# Watermark radioactivity · Phase 1 epic R13

Sixth signal for the NOC Autologous Filter: a pre-admission screen that samples a
candidate checkpoint's outputs and tests them for the green-list watermark. A
checkpoint trained on watermarked (synthetic) text keeps a measurable trace.

- Green list: HMAC-SHA256(key, context ‖ token), γ = 1/4, window 1.
- (context, token) pairs are de-duplicated before scoring, so repeats can't fake a signal.
- Decision is exact integer math: trip iff z = (4G − T)/√(3T) > 4 (one-sided p ≈ 3·10⁻⁵).
- Fewer than 1,000 scored tokens, malformed input or any error trips the signal (fail closed).
- `autologousAdmit(existingFive, radio)` admits only with all six signals present and none tripped.
  The five existing signals stay in the NOC code; this module does not define them.

## Labels (invariant 4)

| Item | Label |
|---|---|
| Tests and `bench.mjs` | SIMULATED SANDBOX: synthetic token streams, no model trained |
| 0 false trips on clean checkpoints; detection rises with contamination and sample size | SIMULATED SANDBOX (`bench-result.sandbox.json`) |
| Hook-up to the live NOC filter and the watermark key | METADATA-ONLY |

## Needs the owner

- The real watermark key and scheme used on UltraMassive output (this uses a test key).
- How many tokens to sample per checkpoint, and the z* threshold.

Run: `node --test sdk/radioactivity/test/*.test.mjs && node sdk/radioactivity/bench.mjs`

Ref: R13, Sander, Fernandez, Durmus, Douze, Furon, "Watermarking Makes Language Models Radioactive" (arXiv 2402.14904, NeurIPS 2024).
