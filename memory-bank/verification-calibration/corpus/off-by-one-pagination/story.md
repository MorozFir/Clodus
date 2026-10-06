---
id: paginate-lists
unit: core
intent: workspace
status: ready
priority: should
---

# Story: paginate-lists

## User Story

**As a** client of the list endpoints
**I want** results split into numbered pages with totals
**So that** I can render page navigation

## Acceptance Criteria

- [ ] **AC-1**: **Given** a list and `page=N`, **When** paginated with size S, **Then** items `(N-1)*S+1 .. N*S` are returned (pages start at 1)
- [ ] **AC-2**: **Given** any list length, **When** paginated, **Then** `totalPages` counts every page that holds at least one item and `hasNext` is true exactly when a later page exists
- [ ] **AC-3**: **Given** `pageSize` above 100, **When** paginated, **Then** 100 is used; **Given** `page` below 1 or not an integer, **Then** `BadRequestError` is raised

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| empty list | `totalPages` 0, `hasNext` false |
| page after the last one | empty `items` |
