---
id: reject-tests-checkpoint
unit: checkpoint-reject
intent: gate-checkpoint-reject-eaffd9bd
status: complete
priority: must
created: 2026-10-09T12:42:17.000Z
assigned_bolt: checkpoint-reject-gate-eaffd9bd
implemented: true
---

# Story: reject-tests-checkpoint

## User Story

**As a** bolt owner at CP-B
**I want** `aidlc-gate checkpoint --name tests --reject` to reopen test authoring
**So that** locked tests can be corrected before I accept them as the oracle

## Acceptance Criteria

- [ ] **Given** phase `locking`, lock epoch 1 and no `tests` checkpoint, **When** `checkpoint --bolt <id> --name tests --reject --reason <text> --approved-by <human>` runs, **Then** exit 0, phase `test-authoring`, `verification/test-lock.json` moved to `verification/gates/test-lock-rejected-<round>-<n>.json`, lock epoch 0, `lock_pending` false
- [ ] **Given** a reject followed by changed tests, **When** `red` and `lock` run, **Then** both pass and the new lock is epoch 1 with the hashes of the changed tests
- [ ] **Given** one red attempt before the reject and `max_red_attempts: 3`, **When** red runs after the reject, **Then** the attempt number is 2 (the counter is not reset)
- [ ] **Given** phase other than `locking`, or the `tests` checkpoint already recorded, **When** the reject runs, **Then** exit 2 naming the required phase; state and lock unchanged
- [ ] **Given** `--reason` or `--approved-by` missing or blank, **When** it runs, **Then** exit 2; nothing changed
- [ ] **Given** a full sequence reject -> red -> lock -> checkpoint tests -> green, **When** it runs on a fixture bolt, **Then** green passes without tamper (exit 0)

## Requirements

- FR-1

## Technical Notes

- `src/gate/loop/commands-lifecycle.ts` (`runCheckpoint`), `phases.ts` (`locking -> test-authoring` owned by `checkpoint`), `src/gate/tests/lock.ts`.

## Dependencies

### Requires
- None

### Enables
- record-checkpoint-rejection
