---
stage: implement
bolt: free-routing-resolve-5036d961
created: 2026-12-15T09:40:00Z
---

## Implementation Walkthrough: free-routing

### Summary

The project rules gain a validated `free_routing` block. A separate routing function wraps ordinary resolution and returns the assignment with a routing verdict. A local cooldown state file records the block after a limit error.

### Structure Overview

Config validation lives next to the other rule validators. Routing is a new module over the unchanged resolver. The state module owns the file. The CLI reports the verdict in `resolve` and exposes `free block` and `free unblock`.

### Completed Work

- [x] `integrations/specsmd/src/models/config/free-routing.ts` - defaults and validation of the block
- [x] `integrations/specsmd/src/models/config/project.ts`, `types.ts` - block wired into the project rules
- [x] `integrations/specsmd/src/schema/models-project.schema.json` - schema of the block
- [x] `integrations/specsmd/src/models/state/cooldown.ts` - read, atomic block, clear of the state file
- [x] `integrations/specsmd/src/models/resolve/free-routing.ts` - routing step with reasons
- [x] `integrations/specsmd/src/models/resolve/types.ts`, `cli/context.ts` - optional bolt type in the bolt models
- [x] `integrations/specsmd/src/models/cli/resolve.ts`, `cli/free.ts`, `cli/main.ts` - routing in `resolve`, block commands
- [x] `.gitignore`, `memory-bank/model-selection.yaml` - state file ignored, example block

### Key Decisions

- **Separate routing function**: `resolveStage` is untouched, so the ordinary result stays byte-identical and other callers (run start, freeze) do not route yet.
- **Routed assignment**: client `opencode`, ordinary tier and complexity, first allowed free model, no client effort.
- **Frozen assignments**: never rerouted (reason `disabled`).
- **Exclusion**: stage `construction.worker` of a `tdd-verified-construction-bolt` is `excluded`.

### Deviations from Plan

None.

### Dependencies Added

None.

### Developer Notes

Run start and the fallback (next bolt) call `free unblock` after a successful free run and `free block` on a limit error.
