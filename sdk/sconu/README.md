# SConU conformal escalation · Phase 1 epic R11

Conformal p-values for the A.R.E. Π/N calibrator. A request whose uncertainty
score is extreme against the calibration set is escalated **before commit**:

- `p ≤ α` (default 5%) → at least FRONTIER
- `p ≤ α_HITL` (default 1%) → HITL, and the ledger commit is blocked until a person approves

p-values are exact rationals `(1 + #{cal ≥ s}) / (n + 1)`, so the decision has no
floating-point step. Each annotated edge carries the SHA-256 of the calibration set,
which ties into AperX's append-only proofs (calibration provenance).

## Labels (invariant 4)

| Item | Label |
|---|---|
| Tests and `bench.mjs` | SIMULATED SANDBOX: synthetic scores, not model entropy |
| In-distribution escalation 5.0% at α = 5% | SIMULATED SANDBOX (`bench-result.sandbox.json`) |
| Wiring into the A.R.E. Π/N calibrator (04 CONFORMAL) | METADATA-ONLY until the site sync |

## Needs the owner's decision

- **Score**: `scoreFromPiN` uses the band width `piBps − nBps` as the nonconformity
  score. SConU itself uses predictive entropy. Pick one before wiring.
- **α and α_HITL**: defaults 5% and 1% are placeholders.
- The masked calibrator weights are not read or changed.

Run: `node --test sdk/sconu/test/*.test.mjs && node sdk/sconu/bench.mjs`

Ref: R11, Wang et al., "SConU: Selective Conformal Uncertainty in Large Language Models" (arXiv 2504.14154).
