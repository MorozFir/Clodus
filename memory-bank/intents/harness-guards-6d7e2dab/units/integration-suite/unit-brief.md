---
unit: integration-suite
intent: harness-guards-6d7e2dab
phase: inception
status: complete
unit_type: cli
default_bolt_type: tdd-verified-construction-bolt
created: 2026-11-06T15:43:38.000Z
updated: 2026-11-06T15:43:38.000Z
---

# Unit Brief: integration-suite

## Purpose

Run the project suite on the topic branch after each integration and before the MR.

## Scope

### In Scope
- suite configuration
- run inside `aidlc-git integrate`, rollback on failure (FR-4)
- recorded result per commit
- check in `aidlc-git intent finish` (FR-5)

### Out of Scope
- CI configuration
- parallel suite runs

## Assigned Requirements

| FR | Requirement | Priority |
|----|-------------|----------|
| FR-4 | Suite after each integration | Must |
| FR-5 | Suite before the MR | Must |

## Domain Concepts

### Key Entities
| Entity | Description | Attributes |
|--------|-------------|------------|
| SuiteResult | outcome of one suite run | commit, commands, status, finished_at |

## Enforcement

`aidlc-git` itself runs the suite and refuses; `--skip-suite` refuses under a worker marker.

## Story Summary

| Metric | Count |
|--------|-------|
| Total Stories | 4 |
| Must Have | 4 |
| Should Have | 0 |
| Could Have | 0 |

### Stories
- [ ] **suite-configuration**: the suite configured as argument arrays - Must - Planned
- [ ] **suite-after-integrate**: the suite run on each merge - Must - Planned
- [ ] **suite-before-finish**: `intent finish` refused without a green tip - Must - Planned
- [ ] **suite-skip-human-only**: a recorded way to skip the suite - Must - Planned
