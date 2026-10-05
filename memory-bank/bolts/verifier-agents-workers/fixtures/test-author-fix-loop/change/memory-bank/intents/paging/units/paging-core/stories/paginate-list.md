---
id: paginate-list
unit: paging-core
intent: paging
status: in-progress
---

# Story: paginate-list

## User Story

**As a** caller of the list API
**I want** a `paginate(items, page, size)` helper
**So that** large lists are returned in pages

## Acceptance Criteria

- [ ] **AC-1** **Given** a list and a page size `n`, **When** page `p` is requested, **Then** items `(p-1)*n` to
  `p*n-1` are returned; page numbers start at 1.
- [ ] **AC-2** **Given** a page after the last one, **When** it is requested, **Then** an empty array is returned.
- [ ] **AC-3** **Given** a `page` or `size` that is not a positive integer, **When** `paginate` is called, **Then** it
  throws `RangeError`.

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Empty list | every page is empty |
