---
id: resume-detects-partial-install
unit: worker-launch
intent: harness-guards-6d7e2dab
status: complete
priority: must
created: 2026-11-06T18:39:51.000Z
assigned_bolt: worker-launch-hardening-6d7e2dab
implemented: true
---

# Story: resume-detects-partial-install

## User Story

**As a** a coordinator
**I want** an interrupted install detected on resume
**So that** tests do not run on half of the dependencies

## Acceptance Criteria

- [ ] **Given** a worktree where `npm ci` was interrupted, **When** `aidlc-run start --resume` runs, **Then** the install runs again
- [ ] **Given** a finished install, **When** `--resume` runs, **Then** no new install starts

## Technical Notes

- Finding f-716c2df254ad; a marker written after a successful install is one option.

## Dependencies

### Requires
- none

### Enables
- none
