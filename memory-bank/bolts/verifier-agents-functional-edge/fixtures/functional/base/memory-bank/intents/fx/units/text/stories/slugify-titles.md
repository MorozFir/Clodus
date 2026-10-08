---
id: slugify-titles
unit: text
intent: fx
status: in-progress
priority: must
---

# Story: slugify-titles

## User Story

**As a** site editor
**I want** page titles turned into URL slugs
**So that** links stay short and readable

## Acceptance Criteria

- [ ] **AC-1**: **Given** a title, **When** `slugify` is called, **Then** the result is the title in lower case with each run of spaces replaced by a single `-` (`"Hello   World"` -> `"hello-world"`)
- [ ] **AC-2**: **Given** a title that contains no letters or digits (empty, only spaces or only punctuation), **When** `slugify` is called, **Then** it throws `InvalidTitleError`
- [ ] **AC-3**: **Given** any title, **When** `slugify` returns, **Then** the slug neither starts nor ends with `-`
- [ ] **AC-4**: **Given** a title whose slug would be longer than 40 characters, **When** `slugify` is called, **Then** the slug is shortened to fit in 40 characters

## Edge Cases

| Ref | Scenario | Expected Behavior |
|-----|----------|-------------------|
| EC-1 | Slug shown in the address bar of the supported browsers | displayed as typed, without percent-encoding |
