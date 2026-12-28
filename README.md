# ultramassive-noc-lite
UltraMassive.ML Enterprise NOC Console &amp; Autotelic Router SDK prototype

## SDK modules and where they plug in

Each module is self-contained and tested on its own. The links to A.R.E., the NOC
and the gateways are planned hook-ups, labelled METADATA-ONLY until deployed.

```mermaid
flowchart LR
  subgraph SDK["sdk/"]
    SC["sconu<br/>conformal escalation (R11)"]
    HN["harness<br/>Ωgeo → UM-ECON-3 → EEOC → tier (R14)"]
    RA["radioactivity<br/>6th filter signal (R13)"]
    LC["layercast<br/>BF16 store, FP32 compute (R3)"]
    CT["control<br/>quarantine, rollback, evidence"]
  end
  SC -. "Π/N calibrator (04 CONFORMAL)" .-> ARE["A.R.E. routing"]
  HN -. "guard loop" .-> ARE
  SC -. "blocks HITL commits" .-> APX["AperX ledger commit"]
  RA -. "pre-admission screen" .-> NOC["NOC Autologous Filter"]
  LC -. "serving precision" .-> GW["12 gateways"]
  ARE --> GW
  CT -. "quarantine / rollback API" .-> ARE
  CT -. "verify evidence chain" .-> APX
```

Dotted arrows are not wired yet. Details and labels are in each module's README.

