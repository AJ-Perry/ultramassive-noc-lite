# The Harness · Phase 1 epic R14

Deterministic, model-independent guard loop for A.R.E. routing. No model, network,
clock or randomness is used, and all math is integer or BigInt fixed-point, so the
same input gives the same verdict on every engine.

Gates, in fixed order (any error ends in HOLD):

1. **Ωgeo ∈ {0, ∞}** (`geofence.mjs`): gateway lockout, source lock, ITAR → US-VA only, TEE filter. ∞ is a symbol, not a number.
2. **UM-ECON-3** (`econ3.mjs`): `cap = BS − (e3 + e4·BC)/γ`, integer milli-APX, deduction rounded up. Paused clock holds.
3. **J.U.L.E.S. EEOC breaker** (`eeoc.mjs`): the Control page's AIR sequence (σ = 0.30), runtime floor 1.00×.
4. Lowest-cost capable tier among admissible gateways.

## Labels (invariant 4)

| Item | Label |
|---|---|
| Unit and property tests in `test/` | SIMULATED SANDBOX (synthetic 12-gateway fixture) |
| `bench.mjs` throughput | SIMULATED SANDBOX (CPU, Node 22), not fleet latency |
| Wiring into the 12 live gateways | METADATA-ONLY until deployed |

The EEOC sequence and UM-ECON-3 formulas are copied from the Control page; this
code reproduces them and checks agreement, it does not prove them.

Run: `node --test sdk/harness/test/*.test.mjs && node sdk/harness/bench.mjs`

Ref: R14, Xu et al., "The Harness: One Agent Harness for Anything that Acts" (Dec 2026).
