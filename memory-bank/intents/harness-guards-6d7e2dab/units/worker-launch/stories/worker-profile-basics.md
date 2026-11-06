---
id: worker-profile-basics
unit: worker-launch
intent: harness-guards-6d7e2dab
status: draft
priority: should
created: 2026-11-06T17:06:29Z
assigned_bolt: worker-launch-fixes-6d7e2dab
implemented: false
---

# Story: worker-profile-basics

## User Story

**As a** a worker
**I want** the plain commands the bolt type needs
**So that** denied commands do not fill the question inbox

## Acceptance Criteria

- [ ] **Given** a generated profile, **When** it is read, **Then** it allows `date`, `echo` and `which`
- [ ] **Given** a generated profile, **When** it is read, **Then** it allows running the completion script of the bolt with `node`, and no other `node` command

## Technical Notes

- none

## Dependencies

### Requires
- none

### Enables
- none
