---
intent: free-model-routing-5036d961
phase: inception
status: draft
created: 2026-12-15T08:21:39Z
updated: 2026-12-15T08:21:39Z
---

# Units: free-model-routing-5036d961

## Requirement-to-Unit Mapping

- **FR-1**: client profile `opencode`, discovery of `-free` models → `opencode-client`
- **FR-2**: routing rule → `free-routing`
- **FR-3**: excluded stages → `free-routing`
- **FR-4**: fallback on limit error → `free-routing`
- **FR-5**: cooldown state → `free-routing`
- **FR-6**: visibility (resolve output, report) → `free-routing`
- **FR-7**: documentation → `routing-docs`

## Units

### opencode-client
- **Purpose**: make `opencode` a known client of model selection.
- **Assigned Requirements**: FR-1
- **Dependencies**: none
- **Interface**: catalogue client descriptor, `aidlc-models discover --client opencode`, Orca launch arguments.

### free-routing
- **Purpose**: decide when a stage goes to a free model, fall back on limit errors, keep the cooldown.
- **Assigned Requirements**: FR-2, FR-3, FR-4, FR-5, FR-6
- **Dependencies**: `opencode-client`
- **Interface**: `free_routing` config block, `aidlc-models resolve --json` routing fields, `aidlc-run` worker
  relaunch, `memory-bank/model-selection.state.yaml`, usage report.

### routing-docs
- **Purpose**: bilingual documentation.
- **Assigned Requirements**: FR-7
- **Dependencies**: `opencode-client`, `free-routing`

## Dependency Graph

    opencode-client ──► free-routing ──► routing-docs
