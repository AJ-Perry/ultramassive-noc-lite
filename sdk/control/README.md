# control · NOC client for quarantine, rollback, approvals and evidence checks

The NOC's side of the A.R.E. control plane. One click in the console maps to one call here:

| Call | Endpoint | Fails closed when |
|---|---|---|
| `quarantine(agentId, reason)` | `POST /v1/agents/{id}/quarantine` | Any step missing from the reply (snapshot, STS revoke, breaker forced open, firewall deny, evidence event), non-2xx, timeout |
| `rollback(agentId, snapshotHash)` | `POST /v1/agents/{id}/rollback` | Reply does not say `matches_snapshot: true` |
| `approve(callHash, reason)` | `POST /v1/approvals` | Call hash is not 64 hex characters |
| `verifyEvidence(from, to)`, `evidenceCoverage(from, to)` | `GET /v1/evidence/...` | Non-2xx or bad body |

`verifyChain(envelopes)` checks a run of `um-evidence/1` envelopes offline (hash chain and
per-envelope hash), and `coverage(envelopes)` counts evidence per mapped control (EU AI Act,
ISO/IEC 42001, NIST AI RMF, OMB M-25-21). `canonical()` produces the same bytes as the Python
gate's `json.dumps(sort_keys=True, separators=(',', ':'), ensure_ascii=False)`; the test fixture
was written by the Python exporter, so the test proves the two agree.

## Labels (invariant 4)

| Item | Label |
|---|---|
| Tests and `bench.mjs` | SIMULATED SANDBOX: a local HTTP stub stands in for the gate |
| Gate endpoints | METADATA-ONLY until the A.R.E. control API is deployed |
| Evidence verification, 20,000 envelopes in about 0.4 s | SIMULATED SANDBOX (`bench-result.sandbox.json`) |

Run: `node --test sdk/control/test/*.test.mjs && node sdk/control/bench.mjs`
