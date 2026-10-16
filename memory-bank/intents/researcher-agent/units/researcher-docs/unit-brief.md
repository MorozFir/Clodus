---
unit: researcher-docs
intent: researcher-agent
phase: inception
status: complete
unit_type: docs
default_bolt_type: simple-construction-bolt
created: 2026-10-09T12:40:00.000Z
updated: 2026-10-09T12:40:00.000Z
---

# Unit Brief: researcher-docs

## Purpose

Document the researcher, the `research` module, installation and the benchmark in English and Russian.

## Scope

### In Scope
- Bilingual researcher documentation
- README researcher section

### Out of Scope
- API reference generation

---

## Assigned Requirements

| FR | Requirement | Priority |
|----|-------------|----------|
| FR-12 | Bilingual documentation | Must |

---

## Story Summary

| Metric | Count |
|--------|-------|
| Total Stories | 2 |
| Must Have | 2 |
| Should Have | 0 |
| Could Have | 0 |

### Stories

| Story ID | Title | Priority | Status |
|----------|-------|----------|--------|
| researcher-docs-bilingual | Bilingual researcher documentation | Must | Planned |
| readme-researcher-section | README researcher section | Must | Planned |

---

## Dependencies

### Depends On
- researcher-agent

### Depended By
- None

---

## Technical Context

Markdown in mirrored `docs/en` and `docs/ru` trees.

---

## Constraints

- Bilingual comments, no agent wording in code, comments or commits (CLAUDE.md §1, §5).
- Each bolt changes only its `owned_paths`.
- Code and tests written by Sonnet workers (`executor: sonnet`) under Orca orchestration.

---

## Success Criteria

- [ ] All acceptance criteria of the stories met
- [ ] Gates and verification loop of the bolt type passed
- [ ] Assigned requirements traced to stories

---

## Bolt Suggestions

| Bolt | Type | Stories |
|------|------|---------|
| researcher-docs-guide | simple-construction-bolt | researcher-docs-bilingual, readme-researcher-section |
