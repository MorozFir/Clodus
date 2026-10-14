---
unit: upstream-relock
intent: gate-upstream-relock
phase: inception
status: complete
unit_type: cli
default_bolt_type: tdd-verified-construction-bolt
created: 2026-10-11T19:43:09Z
updated: 2026-10-11T19:43:09Z
---

# Unit Brief: upstream-relock

## Purpose

Let a human re-lock test files that a merge of the base branch added or changed, so a verified bolt continues after
taking in its base branch.

## Scope

### In Scope
- `src/gate/tests/lock.ts`, `types.ts`, `src/gate/loop/commands-gates.ts`, `gate-cli.ts`, `src/hook/bash-rules.ts`,
  `src/schema/test-lock.schema.json`
- `docs/{en,ru}/verification/loop.md`

### Out of Scope
- Merging branches or resolving merge conflicts
- Production files of the bolt

## Assigned Requirements

- FR-1, FR-2, FR-3, FR-4

## Technical Constraints

- `CLAUDE.md`: bilingual comments and docs; verification files written only by `aidlc-gate`.

## Bolts

- upstream-relock-lock-kind
- upstream-relock-docs

## Story Summary

- **Total Stories**: 2
- **Must Have**: 2

### Stories

- [ ] **upstream-lock-epoch**: `lock --upstream` epoch, acceptance rules, guard, schema - Must - Planned
- [ ] **document-upstream-relock**: procedure and rules in the verification guide - Must - Planned
