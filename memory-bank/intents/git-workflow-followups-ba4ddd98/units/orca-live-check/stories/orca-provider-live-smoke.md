---
id: orca-provider-live-smoke
unit: orca-live-check
intent: git-workflow-followups-ba4ddd98
status: complete
priority: must
created: 2026-10-11T13:30:00.000Z
assigned_bolt: orca-live-check-smoke-ba4ddd98
implemented: true
---

# Story: orca-provider-live-smoke

## User Story

**As a** developer
**I want** the Orca provider checked against a live runtime
**So that** the follow-ups of intent git-workflow-87d7fac1 are closed

## Acceptance Criteria

- [ ] **Given** `AIDLC_GIT_LIVE_ORCA=1` and a reachable Orca runtime, **When** the live test runs, **Then** the reply of the real `orca worktree create --json` is parsed by the provider, the branch rename and the recorded path are verified, and the worktree is removed again
- [ ] **Given** the variable unset or Orca unreachable, **When** the suite runs, **Then** the live test is skipped
- [ ] **Given** the recorded real reply, **When** the fake Orca fixture is compared with it, **Then** the fixture uses the same shape

## Requirements

- FR-4
