# LayerCast · Phase 1 epic R3

Store linear-layer weights in BF16 and upcast each layer's weights to FP32 just
before its matmul, computing in FP32. Goal: BF16 memory with FP32-like stability
across different parallel layouts.

This folder is a **CPU numeric model** of three modes (FP32, BF16 compute, LayerCast)
on a toy 4-layer network. It measures weight bytes and how much the output moves
when the summation order changes (1, 2, 4, 8 splits, a stand-in for tensor-parallel size).

## Sandbox result (150 inputs, `bench-result.sandbox.json`)

| Mode | Weight bytes | Max output shift across splits | Greedy token agrees with FP64 |
|---|---|---|---|
| FP32 | 720,896 | 6.7e-7 | 100% |
| BF16 compute | 360,448 | 3.2e-3 | 97.3% |
| LayerCast | 360,448 | 7.1e-7 | 100% |

LayerCast halves weight bytes here and its split-order shift matches FP32. It does
not make results bit-identical across split orders: FP32 sums are still order
dependent, so bit changes appear in every mode except where BF16 output rounding
happens to hide them. Bit-identical cross-TP replay is the Phase 3 TBIK epic.

The paper reports a 34% memory cut end to end (activations and KV cache stay as
they are), not 50%.

## Labels (invariant 4)

| Item | Label |
|---|---|
| Table above | SIMULATED SANDBOX: CPU, toy model, JS float32 |
| `cpuMs` in the JSON | Not a throughput measure (JS conversion overhead dominates) |
| BF16 + JIT FP32 on the 12 gateways, fleet memory and throughput | METADATA-ONLY: not deployed, needs GPUs |

## Rollout plan for the fleet (not executed)

1. On one staging gateway, serve the same model in FP32 and LayerCast; record GPU memory, tokens/s and P99.
2. Replay a fixed prompt set at TP 1/2/4/8; compare greedy outputs with FP32.
3. Proceed gateway by gateway only if memory drops and throughput is flat or up (Phase 1 gate).
Deployment to the fleet waits for the owner's yes.

Run: `node --test sdk/layercast/test/*.test.mjs && node sdk/layercast/bench.mjs 150`

Ref: R3, Yuan et al., "Understanding and Mitigating Numerical Sources of Nondeterminism in LLM Inference" (arXiv 2506.09501).
