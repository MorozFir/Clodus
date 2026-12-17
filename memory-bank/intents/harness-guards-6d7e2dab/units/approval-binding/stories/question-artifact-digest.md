---
id: question-artifact-digest
unit: approval-binding
intent: harness-guards-6d7e2dab
status: complete
priority: should
created: 2026-11-06T15:43:38.000Z
assigned_bolt: approval-binding-digest-6d7e2dab
implemented: true
---

# Story: question-artifact-digest

## User Story

**As a** a developer
**I want** a stale answer refused
**So that** an answer applies only to what the question showed

## Acceptance Criteria

- [ ] **Given** a question that names an artifact, **When** it is asked, **Then** its SHA-256 is stored
- [ ] **Given** a changed artifact, **When** `aidlc-run answer` runs, **Then** it refuses and names the artifact
- [ ] **Given** a question without an artifact, **When** `aidlc-run answer` runs, **Then** it behaves as before

## Technical Notes

- none

## Dependencies

### Requires
- checkpoint-digest

### Enables
- none
