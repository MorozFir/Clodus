---
unit: round-budget
intent: gate-round-budget-0d16ae8f
phase: inception
status: complete
unit_type: cli
default_bolt_type: tdd-verified-construction-bolt
created: 2026-10-11T13:29:00.000Z
updated: 2026-10-11T13:29:00.000Z
---

# Unit Brief: round-budget

## Purpose

Let a human agree the verify loop budget at the plan stage, raise it at any time, and run fix rounds for selected
non-load-bearing findings.

## Assigned Requirements

| FR | Requirement | Priority |
|----|-------------|----------|
| FR-1 | Budget command | Must |
| FR-2 | Fix round on selected non-load-bearing findings | Must |
| FR-3 | Budget agreed at plan stage | Must |

## Stories

| Story ID | Title | Priority | Status |
|----------|-------|----------|--------|
| raise-loop-budget | Raise the loop budget | Must | Planned |
| fix-round-on-selected-findings | Fix round on selected non-load-bearing findings | Must | Planned |
| plan-stage-loop-budget | Loop budget agreed at the plan stage | Must | Planned |
| document-round-budget | Documentation of the round budget | Must | Planned |

## Bolt Suggestions

| Bolt | Type | Stories |
|------|------|---------|
| round-budget-gate-0d16ae8f | tdd-verified-construction-bolt | raise-loop-budget, fix-round-on-selected-findings |
| round-budget-docs-0d16ae8f | simple-construction-bolt | plan-stage-loop-budget, document-round-budget |
