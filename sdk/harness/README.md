# The Harness · Phase 1 epic R14

Deterministic, model-independent guard loop for A.R.E. routing. No model, network,
clock or randomness is used, and all math is integer or BigInt fixed-point, so the
same input gives the same verdict on every engine.

Gates, in fixed order (any error ends in HOLD):

1. **Ωgeo ∈ {0, ∞}** (`geofence.mjs`): gateway lockout, source lock, ITAR → US-VA only, TEE filter. ∞ is a symbol, not a number.
2. **UM-ECON-3** (`econ3.mjs`): `cap = BS − (e3 + e4·BC)/γ`, integer milli-APX, deduction rounded up. Paused clock holds.
3. **J.U.L.E.S. EEOC breaker** (`eeoc.mjs`): the Control page's AIR sequence (σ = 0.30), runtime floor 1.00×.
4. Lowest-cost capable tier among admissible gateways.

```mermaid
flowchart LR
  REQ([request]) --> G1{"1 · Ωgeo<br/>any admissible gateway?"}
  G1 -- no --> H1["HOLD<br/>BOUNDARY_BREACH_PREVENTED"]
  G1 -- yes --> C{"2 · UM-ECON-3<br/>clock paused?"}
  C -- yes --> H2["HOLD<br/>CLOCK_PAUSED_LIVENESS_GUARD"]
  C -- no --> G2{"exposure within cap?"}
  G2 -- no --> H3["HOLD<br/>UNDERCOLLATERALIZED_EXPOSURE_BLOCKED"]
  G2 -- yes --> P{"purpose is<br/>EMPLOYMENT_SCORING?"}
  P -- no --> G4
  P -- yes --> G3{"3 · EEOC breaker"}
  G3 -- OPEN --> Q["QUARANTINE<br/>EEOC_BREAKER_OPEN"]
  G3 -- REVIEW --> H4["HOLD<br/>EEOC_REVIEW_HOLD"]
  G3 -- CLOSED --> G4{"4 · capable tier<br/>among admissible?"}
  G4 -- no --> H5["HOLD<br/>NO_CAPABLE_GATEWAY · UNKNOWN_TIER"]
  G4 -- yes --> R(["ROUTE<br/>cheapest capable gateway, ties by id"])
```

The first gate that fails decides the verdict. Any thrown error ends in `HOLD` with
`HARNESS_FAIL_CLOSED`. A `ROUTE` adds the request's exposure to `Vopen` in `runLoop`.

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
