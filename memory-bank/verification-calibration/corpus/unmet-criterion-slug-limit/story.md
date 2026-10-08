---
id: page-title-slugs
unit: core
intent: workspace
status: ready
priority: must
---

# Story: page-title-slugs

## User Story

**As a** wiki author
**I want** readable URLs derived from page titles
**So that** links are stable and easy to share

## Acceptance Criteria

- [ ] **AC-1**: **Given** a title, **When** it is slugified, **Then** the slug is lowercase ASCII, diacritics removed, and every run of other characters becomes one `-` with none at the ends
- [ ] **AC-2**: **Given** a slug longer than 60 characters, **When** it is shortened, **Then** it is cut at the last `-` at or before position 60, so that no word is cut in the middle
- [ ] **AC-3**: **Given** a title without letters or digits, **When** it is slugified, **Then** the slug is empty

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| first word longer than 60 characters | the first 60 characters of that word |
