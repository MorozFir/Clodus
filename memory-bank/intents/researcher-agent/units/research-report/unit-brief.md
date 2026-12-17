---
unit: research-report
intent: researcher-agent
phase: inception
status: complete
unit_type: backend
default_bolt_type: tdd-verified-construction-bolt
created: 2026-10-09T12:40:00.000Z
updated: 2026-10-09T12:40:00.000Z
---

# Unit Brief: research-report

## Purpose

Define and enforce the research report contract: schema, validation, citation verification against the fetch log and persistence.

## Scope

### In Scope
- Research report schema and validation
- Citation verification against the fetch log
- Report persistence to memory-bank

### Out of Scope
- Agent prompt (researcher-agent)

---

## Assigned Requirements

| FR | Requirement | Priority |
|----|-------------|----------|
| FR-10 | Research report contract | Must |
| FR-11 | Citation verification | Must |

---

## Story Summary

| Metric | Count |
|--------|-------|
| Total Stories | 3 |
| Must Have | 3 |
| Should Have | 0 |
| Could Have | 0 |

### Stories

| Story ID | Title | Priority | Status |
|----------|-------|----------|--------|
| report-schema-and-validation | Research report schema and validation | Must | Planned |
| citation-verification | Citation verification against the fetch log | Must | Planned |
| report-persistence | Report persistence to memory-bank | Must | Planned |

---

## Dependencies

### Depends On
- research-gateway

### Depended By
- researcher-agent

---

## Technical Context

Go `internal/research/report`, JSON Schema 2020-12.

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
| research-report-contract | tdd-verified-construction-bolt | report-schema-and-validation, citation-verification, report-persistence |
