---
intent: gate-upstream-relock
phase: inception
status: units-decomposed
updated: 2026-10-11T19:43:09Z
---

# gate-upstream-relock - Unit Decomposition

### Unit 1: upstream-relock

**Description**: Upstream lock epoch of `aidlc-gate lock`, its guard rule, schema and documentation.

**Assigned Requirements**: FR-1, FR-2, FR-3, FR-4

**Stories**: upstream-lock-epoch, document-upstream-relock

**Dependencies**: none.

## Bolt Order

`upstream-relock-lock-kind` -> `upstream-relock-docs`
- The documentation bolt overrides the type to `simple-construction-bolt`.
