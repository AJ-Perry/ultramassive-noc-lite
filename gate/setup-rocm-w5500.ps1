# Optional: PyTorch for AMD Radeon Pro W5500 (RDNA1, gfx1012) on Windows, in a private venv.
# AMD's main ROCm releases do not support RDNA1. TheRock's nightly wheels list
# gfx1012 as building; AMD warns nightlies may be unstable and a working runtime
# is not guaranteed. Everything goes into gate\.venv; nothing system-wide.
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
python -m venv .venv
$py = Join-Path $PSScriptRoot '.venv\Scripts\python.exe'
& $py -m pip install --upgrade pip
& $py -m pip install --pre --index-url https://nightly.repo.amd.com/rocm/whl-next/ "torch[device-gfx1012]"
$check = @'
import torch
ok = torch.cuda.is_available()
print("torch", torch.__version__, "| GPU visible:", ok, "| devices:", torch.cuda.device_count() if ok else 0)
if ok:
    for i in range(torch.cuda.device_count()):
        print(" ", i, torch.cuda.get_device_name(i))
'@
& $py -c $check
