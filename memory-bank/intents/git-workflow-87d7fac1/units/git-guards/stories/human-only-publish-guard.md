---
id: human-only-publish-guard
unit: git-guards
intent: git-workflow-87d7fac1
status: complete
priority: must
created: 2026-10-09T11:50:00.000Z
assigned_bolt: git-guards-bash-rules-87d7fac1
implemented: true
---

# Story: human-only-publish-guard

## User Story

**As a** developer
**I want** `aidlc-git publish`, raw `git push` and `gh pr create` to be human-only
**So that** push and MR/PR never happen without my confirmation

## Acceptance Criteria

- [ ] **Given** a role run, **When** any of these commands runs, **Then** denied
- [ ] **Given** the main session, **When** any of these commands runs, **Then** denied with the message to ask the developer to run it (`! <command>`)
- [ ] **Given** `aidlc-git publish` without `--confirm`, **When** it runs, **Then** allowed (no side effects)

## Requirements

- FR-16

## Technical Notes

- Extends the existing human-only mechanism of `bash-rules.ts`.

## Dependencies

### Requires
- protected-branch-guard

### Enables
- None
