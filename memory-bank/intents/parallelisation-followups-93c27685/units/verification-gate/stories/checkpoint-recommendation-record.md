---
id: checkpoint-recommendation-record
unit: verification-gate
intent: parallelisation-followups-93c27685
status: complete
priority: must
created: 2026-10-30T15:00:00.000Z
assigned_bolt: verification-gate-single-review-93c27685
implemented: true
---

# Story: checkpoint-recommendation-record

## User Story

**As a** coordinator running a bolt at any autonomy level
**I want** CP-A, CP-B, procedural conflicts and gate resumes inside the bolt to be decided by recommendation
**So that** the bolt asks the human a single question, at CP-C

## Acceptance Criteria

- [ ] **Given** any autonomy level, **When** `aidlc-gate checkpoint` records CP-A or CP-B, **Then** a recommendation record without a human approver is accepted and carries the reason `review after bolt end`
- [ ] **Given** a procedural conflict or a gate resume inside the bolt, **When** it is decided, **Then** it is recorded by recommendation with the same reason and no question event is created
- [ ] **Given** a spec-wrong conflict, a scope change or an abort, **When** it is raised, **Then** it is surfaced immediately as a question

## Technical Notes

- `src/autonomy/**` rules and the checkpoint command of the gate loop.

## Dependencies

### Requires
- none

### Enables
- none
