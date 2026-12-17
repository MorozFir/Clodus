---
unit: stability-scope
intent: gate-stability-scope-e4146226
phase: inception
status: complete
unit_type: cli
default_bolt_type: tdd-verified-construction-bolt
created: 2026-10-14T13:48:21Z
updated: 2026-10-14T13:48:21Z
---

# Unit Brief: stability-scope

## Purpose

Limit the stability reruns of the green gate to the tests of the bolt.

## Scope

### In Scope
- `src/gate/tests/green.ts` (stability step), `src/gate/tests/traceability.ts` (read only)
- `docs/{en,ru}/verification/loop.md`

### Out of Scope
- Splitting long test selections into several runs
- Other green steps

## Assigned Requirements

- FR-1, FR-2

## Bolts

- stability-scope-bolt-tests-e4146226
- stability-scope-docs-e4146226

## Story Summary

- **Total Stories**: 2
- **Must Have**: 2

### Stories

- [ ] **stability-bolt-tests**: stability reruns the planned and finding-linked tests of the bolt - Must - Planned
- [ ] **document-stability-scope**: stability set in the verification guide - Must - Planned
