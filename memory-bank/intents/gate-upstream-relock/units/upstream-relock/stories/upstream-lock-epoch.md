---
id: upstream-lock-epoch
unit: upstream-relock
intent: gate-upstream-relock
status: complete
priority: must
created: 2026-10-11T19:43:09.000Z
assigned_bolt: upstream-relock-lock-kind
implemented: true
---

# Story: upstream-lock-epoch

## User Story

**As a** bolt owner
**I want** to re-lock the test files that a merge of the base branch added or changed
**So that** a verified bolt continues after its branch takes in the base branch without conflicts or other records

Requirement: FR-1, FR-2, FR-3

## Acceptance Criteria

- [ ] **Given** a locked bolt whose branch merged `<ref>`, so that test files were added, modified or removed exactly as in `<ref>`, **When** `aidlc-gate lock --bolt <id> --upstream <ref> --approved-by <name>` runs, **Then** the next epoch has `kind: upstream`, `ref`, `commit`, `approved_by` and the sorted `files`, the files are re-snapshotted, and the next green passes its tamper step
- [ ] **Given** a modified locked test file whose content differs from `<ref>:<path>`, **When** the command runs, **Then** it is accepted if the additive check of the previous epoch passes for it and refused otherwise
- [ ] **Given** an added test file absent from `<ref>` or with other content, or a removed file present in `<ref>`, **When** the command runs, **Then** it is refused with one message per file and `test-lock.json` is unchanged
- [ ] **Given** an unknown `<ref>`, no lock, or a phase other than `awaiting-human`/`implementing`, **When** the command runs, **Then** it is refused with the cause; the phase is never changed by the command
- [ ] **Given** a role run, **When** it calls `aidlc-gate lock ... --upstream ...`, **Then** the guard hook denies it; plain `lock` keeps its current treatment
- [ ] **Given** a lock with an `upstream` entry, **When** it is read, validated or extended, **Then** it validates and the extension compares against the upstream snapshot; the command writes no conflict, finding or report

## Technical Notes

- Content of `<ref>:<path>` via `git show` (or `git cat-file`), argument array, configurable command timeout.

## Dependencies

### Requires
- None

### Enables
- document-upstream-relock
