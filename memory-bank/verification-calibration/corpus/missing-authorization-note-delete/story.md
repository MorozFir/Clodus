---
id: delete-own-note
unit: core
intent: workspace
status: ready
priority: must
---

# Story: delete-own-note

## User Story

**As a** user of the notes API
**I want** to delete one of my notes
**So that** drafts I no longer need disappear

## Acceptance Criteria

- [ ] **AC-1**: **Given** a note owned by the caller, **When** `DELETE /notes/:id` is called, **Then** the note is removed
- [ ] **AC-2**: **Given** an id with no note, **When** `DELETE /notes/:id` is called, **Then** `NotFoundError` is raised (mapped to 404)

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| note owned by another user | treated like a missing note, as in `updateNote` |
