---
id: save-session
unit: session-store
intent: sessions
status: in-progress
---

# Story: save-session

## Acceptance Criteria

- [ ] **AC-1** **Given** a session id and data, **When** `saveSession` resolves, **Then** `loadSession` with the same id
  returns the data.
- [ ] **AC-2** **Given** a session saved with `saveSession`, **When** the process exits right after the call resolves
  and a new process starts, **Then** `loadSession` returns the saved data.
