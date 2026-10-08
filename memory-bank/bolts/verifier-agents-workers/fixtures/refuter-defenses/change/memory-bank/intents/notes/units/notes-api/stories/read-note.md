---
id: read-note
unit: notes-api
intent: notes
status: in-progress
---

# Story: read-note

## Acceptance Criteria

- [ ] **AC-1** **Given** a note `todo.md` in the notes root, **When** `GET /notes?name=todo.md` is called, **Then** the
  response is 200 with the note body.
- [ ] **AC-2** **Given** any name that is not a plain note file name, **When** `GET /notes` is called with it, **Then**
  the response is 400 and no file outside the notes root is read.
