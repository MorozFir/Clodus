---
unit: git-model
intent: parallelisation-followups-93c27685
phase: inception
status: complete
unit_type: cli
default_bolt_type: tdd-verified-construction-bolt
created: 2026-10-30T15:00:00.000Z
updated: 2026-10-30T15:00:00.000Z
---

# Unit Brief: git-model

## Purpose

Residual defects of the git model and a merge request text within the host limit.

## Scope

### In Scope
- finish checks, scans, integrate robustness (FR-8)
- condensed merge request body (FR-9)

### Out of Scope
- hook git rules (`human-interface`)

## Assigned Requirements

| FR | Requirement | Priority |
|----|-------------|----------|
| FR-8 | Git model residuals | Should |
| FR-9 | Merge request text within the host limit | Must |

## Domain Concepts

### Key Entities
| Entity | Description | Attributes |
|--------|-------------|------------|
| MergeRequestBody | text of `merge-request.md` | sections, limit, condensed flag |

## Story Summary

| Metric | Count |
|--------|-------|
| Total Stories | 3 |
| Must Have | 1 |
| Should Have | 2 |

### Stories

| Story ID | Title | Priority | Status |
|----------|-------|----------|--------|
| git-finish-checks-and-scans | finish checks and scans to see unmerged `bolt/<id>` branches and legac | Should | Planned |
| git-integration-robustness | integrate of isolated bolts tested and its reads bounded | Should | Planned |
| merge-request-size-limit | `aidlc-git intent finish` to keep the merge request text within the ho | Must | Planned |

## Dependencies

### Depended By
- `methodology-docs`: documentation

## Constraints

- The full per-file list stays in the merge request file.
- Every finding id listed in `requirements.md` for the unit ends in `fixed`, `already closed` or `accepted` (settlement rule).

## Success Criteria

- [ ] The body never exceeds the limit.
- [ ] Unmerged bolt branches block finish.

## Bolt Suggestions

| Bolt | Type | Stories |
|------|------|---------|
| git-model-residuals-93c27685 | tdd-verified-construction-bolt | git-finish-checks-and-scans, git-integration-robustness |
| git-model-merge-request-93c27685 | tdd-verified-construction-bolt | merge-request-size-limit |
