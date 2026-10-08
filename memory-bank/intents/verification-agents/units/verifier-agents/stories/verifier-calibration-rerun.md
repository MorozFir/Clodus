---
id: verifier-calibration-rerun
unit: verifier-agents
intent: verification-agents
status: complete
priority: should
created: 2026-10-08T15:33:48.000Z
assigned_bolt: verifier-agents-tuning
implemented: true
---

# Story: verifier-calibration-rerun

## User Story

**As a** maintainer of the verification loop
**I want** a second calibration run on the tuned roles and the reviewed corpus, compared with run 1
**So that** the effect of the tuning is measured against the thresholds instead of assumed

## Acceptance Criteria

- [ ] **AC-1**: **Given** the tuned role files committed and the corpus updated, **When** the runbook is followed, **Then** every verifier role runs on all 16 fixtures (run 1 of the new date) with `--parallel 2` when more than 3 GiB of memory is free, else `--parallel 1`, and every output is ingested and tallied with `aidlc-gate`
- [ ] **AC-2**: **Given** the run results, **When** the report is written, **Then** `reports/<YYYY-MM-DD>-calibration.md` holds the generated sections and a comparison with run 1 (2026-10-06) per role: recall, precision on clean controls, finding precision, refuter agreement
- [ ] **AC-3**: **Given** the budget, **When** pass^3 is considered, **Then** runs 2 and 3 of `sql-injection-user-search`, `off-by-one-pagination`, `unmet-criterion-slug-limit` and `clean-heading-anchors` are executed if the budget allows, and the report states either way whether pass^3 was measured
- [ ] **AC-4**: **Given** the new report, **When** the acceptance checks of `verifier-agents-calibration` run, **Then** the report is consistent with its results (summary rows, prompt hashes, failures)

## Technical Notes

- The harness stops on usage, session or authentication limits; `--resume` continues after a reset.

## Dependencies

### Requires
- functional-severity-root-cause
- refuter-coverage-severity
- calibration-corpus-label-review

### Enables
- calibration-results-docs

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| a usage limit stops the run | resume after the reset; only complete fixture runs are scored |
| a role exceeds `maxTurns` | recorded as a failure in the report |

## Out of Scope

- Changes to the thresholds or to the default bolt type
