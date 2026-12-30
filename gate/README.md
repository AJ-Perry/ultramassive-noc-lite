# Phase 1 gate runner

Run this on one staging gateway with a GPU, from the repo root:

```bash
git clone https://github.com/AJ-Perry/ultramassive-noc-lite && cd ultramassive-noc-lite
bash gate/run-phase1-gate.sh                       # synthetic 8-layer model
bash gate/run-phase1-gate.sh --hf-model <path>     # your served model (needs transformers)
```

It checks the Phase 1 gate items that can be checked on one host:

| Gate item | How |
|---|---|
| Safety loops pass 100% | Harness, SConU, radioactivity and LayerCast test suites |
| OOD fail-safe | SConU in-distribution escalation ≤ α + 1.5 points |
| Memory drops | LayerCast peak GPU memory < FP32 |
| Throughput flat or up | LayerCast rows/s ≥ 98% of FP32 (`--throughput-tolerance`) |

The JSON is labelled LIVE VERIFIED only when CUDA is present; otherwise SIMULATED SANDBOX.
Fleet-wide memory and throughput still need this run on each gateway.
Results go to `gate/out/<time>/` with a SHA256SUMS file. Nothing is sent anywhere.

On a CPU-only machine the LayerCast throughput check fails, because the per-layer
upcast costs more than it saves there. The paper also reports no speedup, so the
GPU result decides this item.

## Windows

In PowerShell from the repo root: `./gate/run-phase1-gate.ps1` (same arguments).
For the W5500s, run `./gate/setup-rocm-w5500.ps1` first.

## AMD Radeon Pro W5500 (RDNA1)

AMD's main ROCm releases don't support RDNA1. To try anyway, run
`bash gate/setup-rocm-w5500.sh` first. It installs AMD's nightly PyTorch for
gfx1012 from TheRock into `gate/.venv` only, then checks that the GPUs are visible.
AMD warns that nightly builds may be unstable and that a listed target may still
fail at runtime. The gate runner uses `gate/.venv` automatically when it exists.
W5500 numbers are a local proxy, not the fleet's GPUs.
