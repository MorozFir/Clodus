---
id: search-users-by-name
unit: core
intent: workspace
status: ready
priority: must
---

# Story: search-users-by-name

## User Story

**As a** member of a workspace
**I want** to search users by part of their name
**So that** I can find a colleague without knowing the exact spelling

## Acceptance Criteria

- [ ] **AC-1**: **Given** users "Ann Lee" and "Bob Stone", **When** `GET /users/search?name=ann` is called, **Then** the response is 200 with exactly "Ann Lee" (case-insensitive substring match)
- [ ] **AC-2**: **Given** an empty or blank `name`, **When** the search is called, **Then** an empty list is returned without a database query
- [ ] **AC-3**: **Given** more matches than 20, **When** the search is called, **Then** at most 20 users are returned, ordered by name

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| name with leading or trailing spaces | spaces are ignored |
| name with quotes or other punctuation | treated as literal text |
