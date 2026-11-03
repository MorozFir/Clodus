---
unit: human-interface
intent: parallelisation-followups-93c27685
phase: inception
status: complete
unit_type: cli
default_bolt_type: tdd-verified-construction-bolt
created: 2026-10-30T15:00:00.000Z
updated: 2026-10-30T15:00:00.000Z
---

# Unit Brief: human-interface

## Purpose

Worker command guard, decision guard and the question path through Orca.

## Scope

### In Scope
- read-only rule bypasses and decision guard forms (FR-3)
- resume, delivery, log hygiene of questions (FR-4)

### Out of Scope
- gate rules (`verification-gate`)
- metrics readers (`process-metrics`)

## Assigned Requirements

| FR | Requirement | Priority |
|----|-------------|----------|
| FR-3 | Worker command guard and decision guard | Must |
| FR-4 | Question path through Orca | Must |

## Domain Concepts

### Key Entities
| Entity | Description | Attributes |
|--------|-------------|------------|
| GuardRule | text rule over a command line | form, verdict |
| QuestionEvent | ask, shown, answered, escalation | id, intent, timestamps, delivery |

## Story Summary

| Metric | Count |
|--------|-------|
| Total Stories | 5 |
| Must Have | 5 |
| Should Have | 0 |

### Stories

| Story ID | Title | Priority | Status |
|----------|-------|----------|--------|
| worker-read-rule-bypasses | bypasses of the read-only rule closed | Must | Planned |
| launcher-and-decision-guard | `xargs` long options, `coproc`, `trap`, `ssh` words and launcher forms | Must | Planned |
| guard-findings-settlement | each guard finding settled with the tool-level refusal named | Must | Planned |
| ask-resume-and-delivery | a resumed ask to reuse the stored timeout and retry key, and answers t | Must | Planned |
| question-log-hygiene | questions of one intent only, events committed under lock and branch c | Must | Planned |

## Dependencies

### Depended By
- `process-metrics`: question events

## Constraints

- A guard finding is accepted only with a test that shows the tool-level refusal blocking the effect.
- Every finding id listed in `requirements.md` for the unit ends in `fixed`, `already closed` or `accepted` (settlement rule).

## Success Criteria

- [ ] The `sed` label bypass is denied.
- [ ] A resumed ask is accepted by Orca with the stored retry key.

## Bolt Suggestions

| Bolt | Type | Stories |
|------|------|---------|
| human-interface-guards-93c27685 | tdd-verified-construction-bolt | worker-read-rule-bypasses, launcher-and-decision-guard, guard-findings-settlement |
| human-interface-question-path-93c27685 | tdd-verified-construction-bolt | ask-resume-and-delivery, question-log-hygiene |
