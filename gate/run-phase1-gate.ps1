# Phase 1 gate runner for Windows. Run from the repo root in PowerShell.
# Needs Node 22+ and Python 3 with PyTorch. Reads and writes only inside this
# folder and sends nothing anywhere. Extra arguments go to layercast_gpu.py.
$ErrorActionPreference = 'Continue'
$out = Join-Path 'gate\out' (Get-Date).ToUniversalTime().ToString('yyyyMMddTHHmmssZ')
New-Item -ItemType Directory -Force -Path $out | Out-Null
$status = 0
$py = 'python'; if (Test-Path 'gate\.venv\Scripts\python.exe') { $py = 'gate\.venv\Scripts\python.exe' }
foreach ($e in 'harness','sconu','radioactivity','layercast') {
  $files = @(Get-ChildItem "sdk\$e\test\*.test.mjs" | ForEach-Object { $_.FullName })
  $log = Join-Path $out "$e-tests.txt"
  & node --test $files *> $log
  if ($LASTEXITCODE -eq 0) { "PASS  $e tests" } else { "FAIL  $e tests"; Get-Content $log -Tail 20; $status = 1 }
}
node sdk\sconu\bench.mjs | Out-File -Encoding utf8 (Join-Path $out 'sconu-bench.json')
$b = Get-Content (Join-Path $out 'sconu-bench.json') -Raw | ConvertFrom-Json
$r = $b.rows | Where-Object { $_.shiftBps -eq 0 }
if ($r.escalatedRate -le 0.065) { "PASS  SConU validity $($r.escalatedRate)" } else { "FAIL  SConU validity $($r.escalatedRate)"; $status = 1 }
& $py gate\layercast_gpu.py --out (Join-Path $out 'layercast-gate.json') @args *> (Join-Path $out 'layercast-log.txt')
if ($LASTEXITCODE -eq 0) { 'PASS  LayerCast memory and throughput' } else { "FAIL  LayerCast gate (see $out\layercast-gate.json)"; $status = 1 }
try { $g = Get-Content (Join-Path $out 'layercast-gate.json') -Raw | ConvertFrom-Json; "      label: $($g.label) | device: $($g.device)" } catch {}
Get-ChildItem $out -File | Get-FileHash -Algorithm SHA256 | ForEach-Object { "$($_.Hash.ToLower())  $(Split-Path $_.Path -Leaf)" } | Out-File -Encoding ascii (Join-Path $out 'SHA256SUMS')
"Results in $out. Phase 1 gate: $(if ($status -eq 0) {'PASS'} else {'FAIL'})"
exit $status
