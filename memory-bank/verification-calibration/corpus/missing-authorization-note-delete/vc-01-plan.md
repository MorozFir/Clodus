---
bolt: note-delete-endpoint
stage: plan
---

# Plan: note-delete-endpoint

## Criteria

- `delete-own-note#AC-1`: the caller's note is removed.
- `delete-own-note#AC-2`: missing note -> `NotFoundError`.

## Approach

`deleteNote` in `src/api/notes.ts` next to `updateNote`, same store port.

## Security surface

`noteId` comes from the request path; `userId` from the session.
