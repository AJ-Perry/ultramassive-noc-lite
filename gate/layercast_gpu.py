#!/usr/bin/env python3
"""Phase 1 LayerCast gate on real hardware [R3].

Compares FP32, BF16 and LayerCast (BF16 weights, upcast to FP32 per layer at
matmul time) on the same model: weight memory, peak GPU memory, throughput, and
whether the greedy output for a row changes with batch size (a known source of
GPU nondeterminism). Needs only PyTorch. With --hf-model it loads a Hugging Face
causal LM (needs `transformers`); otherwise it builds a synthetic Linear stack.

Labels: LIVE VERIFIED only when run on CUDA; anything else is SIMULATED SANDBOX.
"""
import argparse, json, time, hashlib, platform
import torch, torch.nn as nn, torch.nn.functional as F


class LayerCastLinear(nn.Module):
    def __init__(self, lin: nn.Linear):
        super().__init__()
        self.register_buffer("w16", lin.weight.detach().to(torch.bfloat16).contiguous())
        self.register_buffer("b16", None if lin.bias is None else lin.bias.detach().to(torch.bfloat16))

    def forward(self, x):
        w = self.w16.float()  # JIT upcast, freed after this layer
        b = None if self.b16 is None else self.b16.float()
        return F.linear(x.float(), w, b)


def to_layercast(model: nn.Module) -> nn.Module:
    for name, child in model.named_children():
        if isinstance(child, nn.Linear):
            setattr(model, name, LayerCastLinear(child))
        else:
            to_layercast(child)
    return model  # non-Linear params (norms, embeddings) stay FP32


def synthetic(d, layers, vocab, seed):
    g = torch.Generator().manual_seed(seed)
    mods = []
    for _ in range(layers):
        lin = nn.Linear(d, d)
        with torch.no_grad():
            lin.weight.copy_(torch.randn(d, d, generator=g) / d ** 0.5); lin.bias.zero_()
        mods += [lin, nn.GELU()]
    head = nn.Linear(d, vocab, bias=False)
    with torch.no_grad():
        head.weight.copy_(torch.randn(vocab, d, generator=g) / d ** 0.5)
    return nn.Sequential(*mods, head)


def build(args, mode, dev):
    if args.hf_model:
        from transformers import AutoModelForCausalLM
        m = AutoModelForCausalLM.from_pretrained(args.hf_model, torch_dtype=torch.float32)
    else:
        m = synthetic(args.d, args.layers, args.vocab, args.seed)
    m.eval()
    if mode == "bf16":
        m = m.to(torch.bfloat16)
    elif mode == "layercast":
        to_layercast(m)
    return m.to(dev)


def weight_bytes(m):
    return sum(t.numel() * t.element_size() for t in list(m.parameters()) + list(m.buffers()))


@torch.no_grad()
def run(m, x, mode, hf):
    if hf:
        out = m(input_ids=x).logits[:, -1, :]
    else:
        out = m(x.to(torch.bfloat16) if mode == "bf16" else x)
    return out.float()


def make_inputs(args, dev):
    g = torch.Generator().manual_seed(args.seed + 1)
    if args.hf_model:
        return torch.randint(0, 1000, (args.rows, args.seq), generator=g).to(dev)
    return torch.randn(args.rows, args.d, generator=g).to(dev)


def measure(args, mode, dev):
    cuda = dev.type == "cuda"
    if cuda:
        torch.cuda.empty_cache(); torch.cuda.reset_peak_memory_stats()
    m = build(args, mode, dev)
    x = make_inputs(args, dev)
    # batch-size invariance: same rows computed in batches of different size
    tokens = {}
    for bs in args.batch_sizes:
        outs = [run(m, x[i:i + bs], mode, bool(args.hf_model)) for i in range(0, args.rows, bs)]
        tokens[bs] = torch.cat(outs).argmax(-1).cpu()
    base = tokens[args.batch_sizes[0]]
    flips = sum(int((tokens[bs] != base).sum()) for bs in args.batch_sizes[1:])
    # throughput at the largest batch
    bs = max(args.batch_sizes); xb = x[:bs]
    for _ in range(3): run(m, xb, mode, bool(args.hf_model))
    if cuda: torch.cuda.synchronize()
    t0 = time.perf_counter()
    for _ in range(args.iters): run(m, xb, mode, bool(args.hf_model))
    if cuda: torch.cuda.synchronize()
    dt = time.perf_counter() - t0
    res = {
        "weightBytes": weight_bytes(m),
        "peakGpuBytes": torch.cuda.max_memory_allocated() if cuda else None,
        "rowsPerSec": round(bs * args.iters / dt, 2),
        "greedyFlipsAcrossBatchSizes": flips,
        "rowsChecked": args.rows * (len(args.batch_sizes) - 1),
    }
    del m
    return res


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--hf-model"); p.add_argument("--d", type=int, default=2048)
    p.add_argument("--layers", type=int, default=8); p.add_argument("--vocab", type=int, default=32000)
    p.add_argument("--rows", type=int, default=64); p.add_argument("--seq", type=int, default=64)
    p.add_argument("--batch-sizes", type=int, nargs="+", default=[1, 8, 32])
    p.add_argument("--iters", type=int, default=20); p.add_argument("--seed", type=int, default=2027)
    p.add_argument("--throughput-tolerance", type=float, default=0.02)
    p.add_argument("--out", default="layercast-gate.json")
    args = p.parse_args()
    dev = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    modes = {m: measure(args, m, dev) for m in ("fp32", "bf16", "layercast")}
    f, lc = modes["fp32"], modes["layercast"]
    mem_key = "peakGpuBytes" if dev.type == "cuda" else "weightBytes"
    gate = {
        "memoryDropsVsFp32": lc[mem_key] < f[mem_key],
        "throughputFlatOrUpVsFp32": lc["rowsPerSec"] >= f["rowsPerSec"] * (1 - args.throughput_tolerance),
    }
    gate["pass"] = all(gate.values())
    report = {
        "label": "LIVE VERIFIED" if dev.type == "cuda" else "SIMULATED SANDBOX (no CUDA)",
        "device": torch.cuda.get_device_name(0) if dev.type == "cuda" else platform.processor() or "cpu",
        "torch": torch.__version__, "args": vars(args), "modes": modes, "gate": gate,
    }
    blob = json.dumps(report, sort_keys=True, indent=2)
    report["sha256"] = hashlib.sha256(blob.encode()).hexdigest()
    with open(args.out, "w") as fh:
        json.dump(report, fh, sort_keys=True, indent=2)
    print(json.dumps(report, sort_keys=True, indent=2))
    raise SystemExit(0 if gate["pass"] else 1)


if __name__ == "__main__":
    main()
