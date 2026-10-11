---
id: guard-checkpoint-reject
unit: checkpoint-reject
intent: gate-checkpoint-reject-eaffd9bd
status: complete
priority: must
created: 2026-10-09T12:42:17.000Z
assigned_bolt: checkpoint-reject-gate-eaffd9bd
implemented: true
---

# Story: guard-checkpoint-reject

## User Story

**As a** bolt owner
**I want** `checkpoint --reject` to be human-only
**So that** a role run cannot reject or approve a checkpoint on my behalf

## Acceptance Criteria

- [ ] **Given** a role run (subagent), **When** it runs `aidlc-gate checkpoint --bolt b --name tests --reject --reason r --approved-by h`, **Then** the Bash guard denies it with the human-only message
- [ ] **Given** the main session, **When** it runs the same command, **Then** allowed

## Requirements

- FR-4

## Technical Notes

- `src/hook/bash-rules.ts` already lists `checkpoint`; the test proves the `--reject` form is covered.

## Dependencies

### Requires
- reject-tests-checkpoint

### Enables
- None
