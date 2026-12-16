---
stage: implement
bolt: verifier-selection-gate-3bf017c1
created: 2026-12-16T09:57:00Z
---

## Implementation Walkthrough: verifier-selection

### Summary

`aidlc-gate init` refuses a bolt whose verifier roles and selector are not set in `bolt.md`. The selector is kept in
the loop state and shown by `aidlc-gate status`.

### Structure Overview

The selection rules live in the verifier registry, the config resolver applies them, and the snapshot carries the
selector next to the roles.

### Completed Work

- [x] `integrations/specsmd/src/gate/verifiers/registry.ts` - selection without a default fallback, selector rules
- [x] `integrations/specsmd/src/gate/tests/config.ts` - new override key, required selection, snapshot field
- [x] `integrations/specsmd/src/gate/tests/types.ts` - meaning of `default_roles`
- [x] `integrations/specsmd/src/gate/loop/commands-lifecycle.ts` - selector in `status`
- [x] `integrations/specsmd/src/run/profile.ts` - loads the config without requiring a selection
- [x] `integrations/specsmd/src/schema/loop-state.schema.json` - documents the selector
- [x] `integrations/specsmd/src/schema/verification-config.schema.json` - meaning of `default_roles`

### Key Decisions

- **Selector stored in `config.verifiers`**: it belongs to the roles it names and needs no new top-level state key.
- **Selection not required in `run/profile.ts`**: `aidlc-run start` must accept bolt types that never run `init`.

### Deviations from Plan

None

### Dependencies Added

None

### Developer Notes

After integration every tdd-verified bolt that has no `verification/state.json` needs both keys before `init`.
