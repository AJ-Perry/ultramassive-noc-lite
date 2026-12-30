#!/usr/bin/env bash
# Phase 1 gate runner. Run on the staging gateway, from the repo root.
# Needs: Node 22+, Python 3 with PyTorch (CUDA build on the GPU host).
# It reads and writes only inside this folder and sends nothing anywhere.
set -u
OUT="gate/out/$(date -u +%Y%m%dT%H%M%SZ)"; mkdir -p "$OUT"
status=0
PY=python3; [ -x gate/.venv/bin/python ] && PY=gate/.venv/bin/python
for e in harness sconu radioactivity layercast; do
  if node --test sdk/$e/test/*.test.mjs > "$OUT/$e-tests.txt" 2>&1; then echo "PASS  $e tests"; else echo "FAIL  $e tests"; status=1; fi
done
node sdk/sconu/bench.mjs > "$OUT/sconu-bench.json"
# OOD fail-safe: in-distribution escalation must not exceed alpha + 1.5 points
node -e 'const d=require(process.argv[1]); const r=d.rows.find(x=>x.shiftBps===0); if(r.escalatedRate>0.065){console.log("FAIL  SConU validity",r.escalatedRate);process.exit(1)} console.log("PASS  SConU validity",r.escalatedRate)' "$PWD/$OUT/sconu-bench.json" || status=1
if "$PY" gate/layercast_gpu.py --out "$OUT/layercast-gate.json" "$@" > "$OUT/layercast-stdout.json" 2>"$OUT/layercast-stderr.txt"; then echo "PASS  LayerCast memory and throughput"; else echo "FAIL  LayerCast gate (see $OUT/layercast-gate.json)"; status=1; fi
"$PY" -c 'import json,sys; d=json.load(open(sys.argv[1])); print("      label:", d["label"], "| device:", d["device"])' "$OUT/layercast-gate.json" 2>/dev/null || true
sha256sum "$OUT"/* > "$OUT/SHA256SUMS"
echo "Results in $OUT. Phase 1 gate: $([ $status -eq 0 ] && echo PASS || echo FAIL)"
exit $status
