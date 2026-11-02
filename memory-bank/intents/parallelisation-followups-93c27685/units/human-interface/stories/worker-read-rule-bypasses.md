---
id: worker-read-rule-bypasses
unit: human-interface
intent: parallelisation-followups-93c27685
status: complete
priority: must
created: 2026-10-30T15:00:00.000Z
assigned_bolt: human-interface-guards-93c27685
implemented: true
---

# Story: worker-read-rule-bypasses

## User Story

**As a** maintainer of the worker read-only rule
**I want** bypasses of the read-only rule closed
**So that** a worker cannot write through `sed`, `git grep` options or quoted paths

## Acceptance Criteria

- [ ] **Given** `sed -n "t;w /tmp/x"` or any script with a label or branch command followed by `;` and a writing or executing command, **When** a worker runs it, **Then** it is denied
- [ ] **Given** clustered short options (`sed -ni`), `git grep` long options with a pager, quoted `~` and Bash calls without `cwd`, **When** a worker runs them, **Then** the rule decides on the parsed form and denies the write forms
- [ ] **Given** zsh grouping, **When** parsed, **Then** the zsh grammar is used

## Technical Notes

- FR-3; bolt-execution-runner f-115e18bdad50, f-4ab36757dfee, f-4e8995ec6956 and six more.

## Dependencies

### Requires
- none

### Enables
- none
