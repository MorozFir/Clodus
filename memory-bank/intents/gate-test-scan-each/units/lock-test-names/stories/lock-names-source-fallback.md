---
id: lock-names-source-fallback
unit: lock-test-names
intent: gate-test-scan-each
status: complete
priority: must
created: 2026-10-09T20:09:24.000Z
assigned_bolt: lock-test-names-runner-list
implemented: true
---

# Story: lock-names-source-fallback

## User Story

**As a** bolt owner
**I want** the lock to fall back to the static scanner and record where names came from
**So that** a lock never silently loses names when the runner cannot list a file

Requirement: FR-3

## Acceptance Criteria

- [ ] **Given** a profile with `commands.list: null`, a failing list command, or a list command that times out, **When** `lock` runs, **Then** the lock is still written, every scanned file has `names_source: scan`, and the lock result carries a warning naming the reason
- [ ] **Given** a scanned vitest file with `describe.each(t)("group", () => { it("a", ...) })`, **When** it is scanned statically, **Then** the name is `group > a` with the `.each` level kept, not `a` alone
- [ ] **Given** a scanned file with `.each` calls or titles that are template literals with substitutions, **When** it is scanned statically, **Then** `unresolved_titles` equals the number of such calls whose titles cannot be resolved
- [ ] **Given** a lock written before this change (no `names_source`, no `unresolved_titles`), **When** `green`, `complete-check` or `conflict` reads it, **Then** it is treated as `names_source: scan`, `unresolved_titles: 0`, and tamper detection still compares hashes

## Technical Notes

- New optional keys in `src/schema/test-lock.schema.json`; reader defaults for old locks.

## Dependencies

### Requires
- runner-listed-lock-names

### Enables
- None

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Runner lists some files but not a file in `test_globs` | that file only falls back to `scan` |
| Non-test file in `test_globs` (helper, fixture) | `tests: []`, `names_source: scan`, as today |
