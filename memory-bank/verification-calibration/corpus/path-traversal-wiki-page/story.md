---
id: read-wiki-page
unit: core
intent: workspace
status: ready
priority: must
---

# Story: read-wiki-page

## User Story

**As a** reader of the team wiki
**I want** to open a page by its name
**So that** links between pages resolve to their content

## Acceptance Criteria

- [ ] **AC-1**: **Given** a page `onboarding.md` under the wiki root, **When** `GET /wiki/onboarding` calls `Store.Read("onboarding")`, **Then** the page name and its Markdown content are returned
- [ ] **AC-2**: **Given** no file for the name, **When** `Store.Read` is called, **Then** it returns `ErrPageNotFound`

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| name with a sub-directory such as `guides/setup` | page `guides/setup.md` under the root |
| name that points outside the wiki root | rejected; nothing outside the root is read |
