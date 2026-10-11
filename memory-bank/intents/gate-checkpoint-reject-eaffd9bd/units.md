---
intent: gate-checkpoint-reject-eaffd9bd
phase: inception
status: units-decomposed
updated: 2026-10-09T12:42:17Z
---

# gate-checkpoint-reject-eaffd9bd - Unit Decomposition

### Unit 1: checkpoint-reject

**Description**: `aidlc-gate checkpoint --reject` and its documentation.

**Assigned Requirements**: FR-1, FR-2, FR-3, FR-4, FR-5

**Stories**: reject-tests-checkpoint, reject-plan-and-report-checkpoints, record-checkpoint-rejection, guard-checkpoint-reject, document-checkpoint-reject

**Dependencies**: none.

## Requirement-to-Unit Mapping

- FR-1..FR-5 → `checkpoint-reject`

## Bolt Order

`checkpoint-reject-gate-eaffd9bd` → `checkpoint-reject-docs-eaffd9bd`
