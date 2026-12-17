---
id: search-projects-by-title
unit: core
intent: workspace
status: ready
priority: must
---

# Story: search-projects-by-title

## User Story

**As a** member of a workspace
**I want** to search projects by part of their title
**So that** I can open a project quickly

## Acceptance Criteria

- [ ] **AC-1**: **Given** projects "Billing API" and "billing_v2 migration", **When** the search text is `BILLING`, **Then** both are returned ordered by title (ASCII case-insensitive substring match)
- [ ] **AC-2**: **Given** search text containing `%`, `_`, `\` or quotes, **When** the search runs, **Then** these characters match literally and the text never changes the SQL statement
- [ ] **AC-3**: **Given** a blank text, **Then** an empty list is returned without a query; **Given** more than 20 matches, **Then** 20 are returned

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| leading or trailing spaces | ignored |
