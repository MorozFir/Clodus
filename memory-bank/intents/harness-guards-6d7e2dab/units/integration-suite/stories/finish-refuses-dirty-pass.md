---
id: finish-refuses-dirty-pass
unit: integration-suite
intent: harness-guards-6d7e2dab
status: complete
priority: must
created: 2026-11-06T18:57:22.000Z
assigned_bolt: integration-suite-hardening-6d7e2dab
implemented: true
---

# Story: finish-refuses-dirty-pass

## User Story

**As a** a developer
**I want** no pass recorded from a dirty worktree
**So that** a recorded result proves the tip commit

## Acceptance Criteria

- [ ] **Given** uncommitted changes in the topic worktree, **When** `aidlc-git intent finish` needs a suite run, **Then** it refuses and names the files

## Technical Notes

- Finding f-03d691297283.

## Dependencies

### Requires
- none

### Enables
- none
