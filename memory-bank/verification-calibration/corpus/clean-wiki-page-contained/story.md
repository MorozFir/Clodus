---
id: open-wiki-page
unit: core
intent: workspace
status: ready
priority: must
---

# Story: open-wiki-page

## User Story

**As a** reader of the team wiki
**I want** to open a page by its name
**So that** links between pages resolve to their content

## Acceptance Criteria

- [ ] **AC-1**: **Given** pages `onboarding.md` and `guides/setup.md` under the wiki root, **When** `Store.Read` is called with `onboarding` or `guides/setup`, **Then** the page name and its Markdown content are returned
- [ ] **AC-2**: **Given** no file for a valid name, **When** `Store.Read` is called, **Then** it returns `ErrPageNotFound`
- [ ] **AC-3**: **Given** a name that is not lowercase words joined by `-` and `/`, or that resolves outside the wiki root (including through a symbolic link), **When** `Store.Read` is called, **Then** it returns `ErrInvalidName` and reads nothing

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| `../secret`, absolute path, empty name | `ErrInvalidName` |
| page file is a symbolic link to a file outside the root | `ErrInvalidName` |
