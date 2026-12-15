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
- **FR-8**: verifier registry and selection → `verifier-registry`
- **FR-9**: skill to create a verifier → `verifier-registry`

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

### verifier-registry
- **Purpose**: configurable set of verifier roles per bolt and a skill that creates new verifiers.
- **Assigned Requirements**: FR-8, FR-9
- **Dependencies**: none functionally; scheduled after `free-routing` because both change `src/models/**`
- **Interface**: `verifiers`, `default_roles`, `required_roles` in `memory-bank/verification.yaml`;
  `verification.roles` in `bolt.md`; `aidlc-gate verifier check`; skill `aidlc-verifier-create`.

## Dependency Graph

    opencode-client ──► free-routing ──► routing-docs
                                   └──► verifier-registry
