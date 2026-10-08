---
id: heading-anchors
unit: core
intent: workspace
status: ready
priority: should
---

# Story: heading-anchors

## User Story

**As a** wiki reader
**I want** stable anchors for the headings of a page
**So that** I can link to a section

## Acceptance Criteria

- [ ] **AC-1**: **Given** a Markdown document, **When** anchors are computed, **Then** each line starting with 1 to 6 `#` and a space or tab yields one anchor in document order (a heading without letters or digits yields none): the heading text without a closing `#` sequence, lowercased, characters other than letters, digits, whitespace and `-` removed, whitespace runs replaced by `-`
- [ ] **AC-2**: **Given** a repeated anchor, **When** anchors are computed, **Then** it gets the first suffix `-1`, `-2`, ... that is not already used in the document
- [ ] **AC-3**: **Given** fenced code blocks opened by three backticks or three tildes, **When** anchors are computed, **Then** lines inside them are ignored until the same fence closes the block

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| heading without letters or digits | no anchor |
| seven `#` or no space after `#` | not a heading |
