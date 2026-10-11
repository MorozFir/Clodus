---
id: document-upstream-relock
unit: upstream-relock
intent: gate-upstream-relock
status: draft
priority: must
created: 2026-10-11T19:43:09Z
assigned_bolt: upstream-relock-docs
implemented: false
---

# Story: document-upstream-relock

## User Story

**As a** bolt owner
**I want** the verification guide to describe how to continue a bolt after merging the base branch
**So that** I know when and how to use `lock --upstream`

Requirement: FR-4

## Acceptance Criteria

- [ ] **Given** `docs/en/verification/loop.md` and `docs/ru/verification/loop.md`, **When** this bolt completes, **Then** both describe the procedure, the acceptance rules and the human-only form, with identical content

## Dependencies

### Requires
- upstream-lock-epoch

### Enables
- None
