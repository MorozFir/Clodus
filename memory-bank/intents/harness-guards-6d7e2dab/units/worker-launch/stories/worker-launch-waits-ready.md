---
id: worker-launch-waits-ready
unit: worker-launch
intent: harness-guards-6d7e2dab
status: complete
priority: must
created: 2026-11-06T17:06:29.000Z
assigned_bolt: worker-launch-fixes-6d7e2dab
implemented: true
---

# Story: worker-launch-waits-ready

## User Story

**As a** a coordinator
**I want** the task sent only to a ready agent
**So that** a worker does not sit idle with a lost task

## Acceptance Criteria

- [ ] **Given** an agent that is still starting or updating, **When** the launch runs, **Then** the task is sent after `orca terminal wait --for tui-idle` succeeds
- [ ] **Given** the wait times out, **When** the launch runs, **Then** it fails with a message that names the terminal
- [ ] **Given** the launch steps of `aidlc-run start`, **When** they are printed, **Then** the wait step is between `prepare` and `argv`

## Technical Notes

- Update step 7 of the `bolt-start` skill through a patch in `third_party/specsmd/patches/`.

## Dependencies

### Requires
- none

### Enables
- none
