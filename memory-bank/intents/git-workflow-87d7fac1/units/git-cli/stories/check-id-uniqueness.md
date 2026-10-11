---
id: check-id-uniqueness
unit: git-cli
intent: git-workflow-87d7fac1
status: complete
priority: must
created: 2026-10-09T11:50:00.000Z
assigned_bolt: git-cli-foundation-87d7fac1
implemented: true
---

# Story: check-id-uniqueness

## User Story

**As a** inception or construction skill step
**I want** `aidlc-git id check` to report whether an id is free, taken or not fully checked
**So that** a random or slug collision is caught before any artifact or branch is created

## Acceptance Criteria

- [ ] **Given** an id absent everywhere, **When** `id check` runs, **Then** exit 0 `free`
- [ ] **Given** an id present in `memory-bank/` of the current tree, in `<remote>/<base>` (`ls-tree`), in a local or remote branch name or in a worktree branch, **When** it runs, **Then** exit 4 `taken` with every location
- [ ] **Given** `git fetch --prune` fails (no remote reachable), **When** it runs, **Then** the other sources are checked, a warning is logged, exit 5 `incomplete`
- [ ] **Given** `--kind unit --intent <id>`, **When** it runs, **Then** only `memory-bank/intents/<id>/units/` of the tree, base and branches is searched
- [ ] **Given** `--kind story --intent <id> --unit <unit>`, **When** it runs, **Then** only the stories directory of that unit is searched

## Requirements

- FR-2

## Technical Notes

- Tests: temporary repository with a bare local remote; fetch failure simulated by an unreachable remote URL.

## Dependencies

### Requires
- generate-hashed-ids

### Enables
- None

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Id appears only inside an unrelated file content | not reported (paths and ref names only) |
