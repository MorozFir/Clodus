---
stage: plan
bolt: free-routing-resolve-5036d961
created: 2026-12-15T09:10:00Z
---

## Implementation Plan: free-routing

### Objective
Add the `free_routing` rule block, the routing step of resolution with reasons, and the cooldown state file.

### Deliverables
- `config/free-routing.ts`: validation and defaults of `free_routing`; wired into `config/project.ts`, `config/types.ts`, `schema/models-project.schema.json`.
- `state/cooldown.ts`: read, atomic write (temp file + rename) and clear of `memory-bank/model-selection.state.yaml`; corrupt or missing file reads as no block.
- `resolve/free-routing.ts`: `resolveRouted` returning the assignment and `routing { routed, reason, blocked_until }`; `BoltModels.type` added.
- `cli/resolve.ts` and `cli/main.ts`: routing in `resolve --json`, `routing` row in the table; `cli/block.ts` command `block`/`unblock` for the fallback bolt.
- `.gitignore` entry of the state file; `memory-bank/model-selection.yaml` example block (commented).

### Dependencies
- opencode-client-profile bolt: catalogue client `opencode`, tier `free`.

### Technical Approach
Routing is a separate function over `resolveStage`; `resolveStage` stays unchanged, so the ordinary result is byte-identical. Reason order: disabled, complexity, not-listed, excluded, client-unavailable, no-free-model, cooldown. Routed assignment: client `opencode`, first allowed free model, `client_effort` null.

### Acceptance Criteria
- [ ] All ACs of routing-rule-config, resolve-free-routing, cooldown-state.
