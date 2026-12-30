#!/usr/bin/env bash
# Optional: PyTorch for AMD Radeon Pro W5500 (RDNA1, gfx1012) in a private venv.
# AMD's main ROCm releases do not support RDNA1. TheRock's nightly wheels list
# gfx1012 as building; AMD warns nightlies may be unstable and that a working
# runtime is not guaranteed. Everything goes into gate/.venv; nothing system-wide.
set -eu
cd "$(dirname "$0")"
python3 -m venv .venv
.venv/bin/python -m pip install --upgrade pip
.venv/bin/python -m pip install --pre --index-url https://nightly.repo.amd.com/rocm/whl-next/ "torch[device-gfx1012]"
.venv/bin/python - <<'PY'
import torch
ok = torch.cuda.is_available()
print("torch", torch.__version__, "| GPU visible:", ok, "| devices:", torch.cuda.device_count() if ok else 0)
if ok:
    for i in range(torch.cuda.device_count()):
        print(" ", i, torch.cuda.get_device_name(i))
    x = torch.randn(256, 256, device="cuda")
    print("  matmul check:", float((x @ x).sum().item()) == float((x @ x).sum().item()))
PY
