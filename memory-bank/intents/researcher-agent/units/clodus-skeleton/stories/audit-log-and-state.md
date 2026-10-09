---
id: audit-log-and-state
unit: clodus-skeleton
intent: researcher-agent
status: complete
priority: must
created: 2026-10-09T12:40:00.000Z
assigned_bolt: clodus-skeleton-foundation
implemented: true
---

# Story: audit-log-and-state

## User Story

**As a** module author
**I want** an append-only JSON-lines audit log and a migrated `.clodus/state.db`
**So that** modules record external calls and persist spend and fetch logs consistently

## Acceptance Criteria

- [ ] **Given** an audit event, **When** it is written, **Then** `.clodus/audit.log` receives one JSON line with timestamp, tool, argument hash, status and no argument content
- [ ] **Given** a module that declares SQL migrations, **When** the state store opens, **Then** pending migrations apply once in order and are recorded with their version
- [ ] **Given** `state.db` is deleted, **When** clodus starts, **Then** it is recreated empty and the start succeeds
- [ ] **Given** two clodus processes, **When** both write state concurrently, **Then** both writes succeed (WAL mode, busy timeout)

## Technical Notes

- CGO-free SQLite `ncruces/go-sqlite3` per tech-stack.

## Dependencies

### Requires
- go-module-scaffold

### Enables
- page-fetch-and-fetch-log
- local-only-and-audit
- budget-limits-and-spend-report

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| `.clodus/` not writable | start fails with a message naming the path |
