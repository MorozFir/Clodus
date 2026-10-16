---
id: replace-ordinal-examples
unit: git-skill-wiring
intent: git-workflow-87d7fac1
status: complete
priority: must
created: 2026-10-09T11:50:00.000Z
assigned_bolt: git-skill-wiring-ordinal-cleanup-87d7fac1
implemented: true
---

# Story: replace-ordinal-examples

## User Story

**As a** AI-DLC user
**I want** no ordinal id example in the materialized flow
**So that** skills never suggest numbered ids

## Acceptance Criteria

- [ ] **Given** materialized `.specsmd/aidlc/`, **When** the test scans it, **Then** no `001-{...}`, `001-<slug>` or similar id example remains in `skills/construction/bolt-list.md`, `skills/inception/navigator.md`, `skills/inception/story-create.md`, `README.md` or elsewhere
- [ ] **Given** stage artifact names such as `ddd-01-domain-model.md`, **When** the test scans, **Then** they are not reported (stage order, not ids)
- [ ] **Given** the patches, **When** `aidlc-sync verify` runs, **Then** pass

## Requirements

- FR-3

## Technical Notes

- New patch in `vendor/specsmd/patches/`.

## Dependencies

### Requires
- None

### Enables
- None
