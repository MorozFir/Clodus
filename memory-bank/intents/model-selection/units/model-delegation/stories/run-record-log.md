---
id: run-record-log
unit: model-delegation
intent: model-selection
status: complete
priority: must
created: 2026-10-09T12:52:00.000Z
assigned_bolt: model-delegation-run-records
implemented: true
---

# Story: run-record-log

## User Story

**As a** project maintainer
**I want** an append-only `model-runs.jsonl` per bolt (and per intent for inception) written by `aidlc-models record`
**So that** every delegation is auditable

Requirement: FR-9

## Acceptance Criteria

- [ ] **Given** a delegation outcome, **When** record runs, **Then** one line validating against `aidlc-model-run/v1` is appended
- [ ] **Given** missing usage, **When** record runs, **Then** usage fields are `null`
- [ ] **Given** input containing a `prompt` or secret-like field, **When** record runs, **Then** it is rejected
- [ ] **Given** two concurrent `record` calls, **When** both finish, **Then** the file holds two complete lines

## Technical Notes

- Module `src/models/runs/log.ts`; schema `model-run.schema.json`; append with `O_APPEND` single write.

## Dependencies

### Requires
- resolve-command

### Enables
- subagent-usage-capture
- bolt-model-summary
- cost-quality-report

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Line over 4 KiB | rejected |

## Out of Scope

- Rotation
