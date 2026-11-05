---
unit: verification-gate
intent: parallelisation-followups-93c27685
phase: inception
status: complete
unit_type: cli
default_bolt_type: tdd-verified-construction-bolt
created: 2026-10-30T15:00:00.000Z
updated: 2026-10-30T15:00:00.000Z
---

# Unit Brief: verification-gate

## Purpose

`aidlc-gate`: one review round at the end of every bolt, gate-side execution limits, and verify-loop maintenance.

## Scope

### In Scope
- single review round, CP-A/CP-B by recommendation, removal of the `review` key and per-round mode (FR-11)
- test-run lock and refuter limit applied by the gate (FR-5)
- verify-loop deadlock, `stub_files` amend, named failing test in the coverage step (FR-6)

### Out of Scope
- guards of the worker (`human-interface`)
- run state of `aidlc-run` (`bolt-execution`)
- documentation of unrelated units (`methodology-docs`)

## Assigned Requirements

| FR | Requirement | Priority |
|----|-------------|----------|
| FR-11 | Review only at the end of the bolt, always | Must (first) |
| FR-5 | Execution limits enforced by the gate | Must |
| FR-6 | Verify loop deadlock and gate maintenance | Must / Should |

## Domain Concepts

### Key Entities
| Entity | Description | Attributes |
|--------|-------------|------------|
| ReviewRound | the single review of a bolt | findings, settlements, CP-C decision |
| LoopSnapshot | loop settings frozen at `aidlc-gate init` | limits, version marker |
| RecommendationRecord | decision recorded without a human approver | checkpoint, reason, level |

## Story Summary

| Metric | Count |
|--------|-------|
| Total Stories | 9 |
| Must Have | 7 |
| Should Have | 2 |

### Stories

| Story ID | Title | Priority | Status |
|----------|-------|----------|--------|
| single-review-enforcement | `aidlc-gate` to run exactly one review round after the green gate | Must | Planned |
| checkpoint-recommendation-record | CP-A, CP-B, procedural conflicts and gate resumes inside the bolt to b | Must | Planned |
| review-mode-removal | the `review` key and the per-round mode removed everywhere | Must | Planned |
| running-bolt-snapshot | a running bolt to keep its loop snapshot | Must | Planned |
| verify-loop-deadlock | the loop not to stop in `extending-tests` without an open finding | Must | Planned |
| stub-files-amend | a gate command that amends `verification.stub_files` of a running bolt | Should | Planned |
| coverage-failure-names-test | a failing coverage step to name the failing test | Should | Planned |
| gate-test-run-limits | the red, green, stability and coverage runs of `aidlc-gate` to take th | Must | Planned |
| refuter-limit-precedence | the gate configuration loader to apply the precedence of `execution.ya | Must | Planned |

## Dependencies

### Depended By
- `bolt-execution`: worker brief and bolt type text follow the single round
- `human-interface`: gate command rules

## Constraints

- A running bolt initialised with the old loop keeps its snapshot.
- Every restriction names its tool-level enforcement point; the gate refuses, text guards are secondary.
- Every finding id listed in `requirements.md` for the unit ends in `fixed`, `already closed` or `accepted` (settlement rule).

## Success Criteria

- [ ] After the first review round only the report phase or the single fix pass is reachable.
- [ ] CP-A and CP-B need no human approver at any autonomy level.
- [ ] Gate runs take the shared lock and the worker limit.

## Bolt Suggestions

| Bolt | Type | Stories |
|------|------|---------|
| verification-gate-single-review-93c27685 | tdd-verified-construction-bolt | single-review-enforcement, checkpoint-recommendation-record, review-mode-removal, running-bolt-snapshot |
| verification-gate-loop-fixes-93c27685 | tdd-verified-construction-bolt | verify-loop-deadlock, stub-files-amend, coverage-failure-names-test |
| verification-gate-limits-93c27685 | tdd-verified-construction-bolt | gate-test-run-limits, refuter-limit-precedence |
