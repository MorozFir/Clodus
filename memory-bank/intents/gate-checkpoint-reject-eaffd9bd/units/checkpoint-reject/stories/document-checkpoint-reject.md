---
id: document-checkpoint-reject
unit: checkpoint-reject
intent: gate-checkpoint-reject-eaffd9bd
status: complete
priority: must
created: 2026-10-09T12:42:17.000Z
assigned_bolt: checkpoint-reject-docs-eaffd9bd
implemented: true
---

# Story: document-checkpoint-reject

## User Story

**As a** developer running a verified bolt
**I want** the bolt type definition and the loop guides to describe the reject command
**So that** I know how to ask for changes at each checkpoint

## Acceptance Criteria

- [ ] **Given** `tdd-verified-construction-bolt.md`, **When** it is read, **Then** CP-A, CP-B and CP-C "Need changes" options name `aidlc-gate checkpoint ... --reject --reason <text> --approved-by <human>` and its effect
- [ ] **Given** `docs/en/verification/loop.md` and `docs/ru/verification/loop.md`, **When** they are read, **Then** the transition table and the phase diagram contain `locking --> test-authoring: checkpoint --reject (CP-B)` and the checkpoint section describes the reject, with identical content
- [ ] **Given** the repository, **When** `aidlc-sync verify` runs, **Then** pass

## Requirements

- FR-5

## Technical Notes

- None

## Dependencies

### Requires
- reject-tests-checkpoint

### Enables
- None
