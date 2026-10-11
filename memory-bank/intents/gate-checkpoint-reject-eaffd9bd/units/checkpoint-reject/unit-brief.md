---
unit: checkpoint-reject
intent: gate-checkpoint-reject-eaffd9bd
phase: inception
status: complete
unit_type: cli
default_bolt_type: tdd-verified-construction-bolt
created: 2026-10-09T12:42:17.000Z
updated: 2026-10-09T12:42:17.000Z
---

# Unit Brief: checkpoint-reject

## Purpose

Human rejection at the checkpoints of the verified bolt, recorded by `aidlc-gate`; at CP-B it reopens test authoring.

## Scope

### In Scope
- `aidlc-gate checkpoint --reject` (FR-1..FR-4)
- Bolt type definition and loop guides (FR-5)

### Out of Scope
- Other gate commands and the verification loop rules

## Assigned Requirements

- FR-1, FR-2, FR-3, FR-4, FR-5, FR-6, FR-7

## Technical Constraints

- `CLAUDE.md`: bilingual comments and docs; state writes only through `aidlc-gate` under its lock.
- The documentation bolt overrides the type to `simple-construction-bolt`.

## Bolts

- checkpoint-reject-gate-eaffd9bd
- checkpoint-reject-docs-eaffd9bd

- checkpoint-reject-command-timeout-eaffd9bd
- checkpoint-reject-vitest-root-eaffd9bd

## Story Summary

- **Total Stories**: 7
- **Must Have**: 7
- **Should Have**: 0
- **Could Have**: 0

### Stories

- [ ] **reject-tests-checkpoint**: `aidlc-gate checkpoint --name tests --reject` to reopen test authoring - Must - Planned
- [ ] **reject-plan-and-report-checkpoints**: `checkpoint --name plan|report --reject` to record a rejection without changing the phase - Must - Planned
- [ ] **record-checkpoint-rejection**: every rejection recorded in the loop state history and reflected by `status` and `next` - Must - Planned
- [ ] **guard-checkpoint-reject**: `checkpoint --reject` to be human-only - Must - Planned
- [ ] **document-checkpoint-reject**: the bolt type definition and the loop guides to describe the reject command - Must - Planned
- [ ] **configurable-gate-command-timeout**: the command timeout of the red and green gates configurable - Must - Planned
- [ ] **root-vitest-config**: gate test commands run from the root collect only the package tests - Must - Planned
