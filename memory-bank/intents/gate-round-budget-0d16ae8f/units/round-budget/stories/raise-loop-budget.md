---
id: raise-loop-budget
unit: round-budget
intent: gate-round-budget-0d16ae8f
status: complete
priority: must
created: 2026-10-11T13:29:00.000Z
assigned_bolt: round-budget-gate-0d16ae8f
implemented: true
---

# Story: raise-loop-budget

## User Story

**As a** developer supervising a verified bolt
**I want** to raise max_rounds or max_extra_rounds of a running bolt
**So that** a bolt is not forced into a follow-up bolt only because its round budget is exhausted

## Acceptance Criteria

- [ ] **Given** a bolt in any phase except complete and aborted, **When** `aidlc-gate budget --bolt <id> --add-rounds 1 --reason <text> --approved-by <human>` runs, **Then** the effective `max_rounds` grows by 1 and a history entry with time, approver, reason, old and new limits is appended
- [ ] **Given** `--add-extra-rounds 2`, **When** the command runs, **Then** `max_extra_rounds` grows by 2 and a later `resume --extra-round` succeeds where it failed before
- [ ] **Given** a missing reason or approver, a non-positive value, or phase complete/aborted, **When** the command runs, **Then** it exits with a usage error and the state is unchanged
- [ ] **Given** budget changes, **When** `status` and `report` run, **Then** they show the effective limits and the change history
- [ ] **Given** the bash hook, **When** a non-human role runs `aidlc-gate budget`, **Then** it is denied like the other human-only commands
- [ ] **Given** a state file written before this change, **When** it is loaded, **Then** it is accepted and has an empty budget history

## Dependencies

### Requires
- None

### Enables
- fix-round-on-selected-findings
