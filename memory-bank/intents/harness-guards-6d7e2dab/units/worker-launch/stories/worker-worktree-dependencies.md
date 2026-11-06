---
id: worker-worktree-dependencies
unit: worker-launch
intent: harness-guards-6d7e2dab
status: complete
priority: must
created: 2026-11-06T17:06:29.000Z
assigned_bolt: worker-launch-fixes-6d7e2dab
implemented: true
---

# Story: worker-worktree-dependencies

## User Story

**As a** a worker
**I want** dependencies installed in my worktree
**So that** tests run without a human

## Acceptance Criteria

- [ ] **Given** an isolated bolt worktree with a `package-lock.json`, **When** `aidlc-run start` runs, **Then** `npm ci` runs in it before the launch
- [ ] **Given** `npm ci` fails, **When** `aidlc-run start` runs, **Then** the start is refused and names the command
- [ ] **Given** a resumed run with installed dependencies, **When** `--resume` runs, **Then** no new install starts

## Technical Notes

- At start the worktree equals the tip of the topic branch, so no code of a finished bolt runs.

## Dependencies

### Requires
- none

### Enables
- none
