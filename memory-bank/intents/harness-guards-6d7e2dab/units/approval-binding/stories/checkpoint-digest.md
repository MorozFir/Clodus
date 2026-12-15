---
id: checkpoint-digest
unit: approval-binding
intent: harness-guards-6d7e2dab
status: complete
priority: should
created: 2026-11-06T15:43:38.000Z
assigned_bolt: approval-binding-digest-6d7e2dab
implemented: true
---

# Story: checkpoint-digest

## User Story

**As a** a developer
**I want** an approval tied to what I reviewed
**So that** a later change cannot ride on my approval

## Acceptance Criteria

- [ ] **Given** a checkpoint, **When** `aidlc-gate checkpoint` records an approval, **Then** the digest of the reviewed tree or artifact is stored with `approved_by`
- [ ] **Given** content changed after presentation, **When** the approval is recorded, **Then** it is refused and names the subject
- [ ] **Given** a state file without a digest, **When** it loads, **Then** it stays valid

## Technical Notes

- The gate already holds `reviewed_tree`.

## Dependencies

### Requires
- none

### Enables
- question-artifact-digest
