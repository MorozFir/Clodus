---
id: finish-no-worktree-code
unit: bolt-execution
intent: parallelisation-followups-93c27685
status: complete
priority: must
created: 2026-10-30T15:00:00.000Z
assigned_bolt: bolt-execution-finish-isolation-93c27685
implemented: true
---

# Story: finish-no-worktree-code

## User Story

**As a** coordinator finishing a bolt
**I want** `aidlc-run finish` never to execute code of the bolt worktree
**So that** code a worker wrote on its branch does not run outside the worker permission profile

## Acceptance Criteria

- [ ] **Given** a bolt worktree with executable markers planted at `bolt-complete.cjs`, the `aidlc-git` launcher, a dist file and any other executable path, **When** `finish` runs, **Then** no marker runs
- [ ] **Given** a bolt record not marked complete, **When** `finish` runs, **Then** it refuses and names the missing completion
- [ ] **Given** `AIDLC_GIT_BIN` pinned to the topic launcher, **When** `finish` runs, **Then** the dist of the topic worktree is used, not the dist of the bolt worktree

## Technical Notes

- FR-1; findings f-ac284ea98ddf, f-b3e28a7427d3, f-e76a97accaee and six more. The same rule applies when the coordinator runs `bolt-complete.cjs` itself.

## Dependencies

### Requires
- none

### Enables
- none
