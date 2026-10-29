---
id: comparison-report
unit: process-metrics
intent: parallelisation-44ef99e2
status: complete
priority: must
created: 2026-10-19T18:15:00.000Z
assigned_bolt: process-metrics-report-44ef99e2
implemented: true
---

# Story: comparison-report

## User Story

**As a** developer closing intent parallelisation-44ef99e2
**I want** a final report that compares the metrics of this intent with the baseline and with the NFR "Process"
targets
**So that** the effect of the new execution and git model is shown from facts before the MR/PR to `dev`

## Acceptance Criteria

- [ ] **Given** `metrics/baseline.json` and `metrics/targets.yaml` in `memory-bank/intents/parallelisation-44ef99e2/`,
  **When** `aidlc-metrics report --intent parallelisation-44ef99e2 --baseline
  memory-bank/intents/parallelisation-44ef99e2/metrics/baseline.json --targets
  memory-bank/intents/parallelisation-44ef99e2/metrics/targets.yaml --out
  memory-bank/intents/parallelisation-44ef99e2/metrics/final.md` runs, **Then** it exits 0 and writes `final.md` and
  `final.json` with `schema: "aidlc-metrics-report/v1"` and `kind: "comparison"`
- [ ] **Given** `final.json`, **When** it is parsed, **Then** `comparison[]` has one entry per metric present in the
  baseline aggregate or in the targets, with `metric`, `baseline` (aggregate median or `null`), `result` (value of
  the intent or `null`), `delta` (`result - baseline` or `null`), `target` (from `targets.yaml` or `null`) and
  `verdict` one of `met`, `not-met`, `no-target`, `unavailable`
- [ ] **Given** a fixture with target `git.record_commits_per_integration` `= 0` and result 0, and target
  `exec.parallel_speedup` `< 1` with result 1.2, **When** the report runs, **Then** the first verdict is `met` and the
  second `not-met`; a metric whose result is `unavailable` gets verdict `unavailable` with the reason copied from the
  MetricSet
- [ ] **Given** `final.md`, **When** it is read, **Then** it contains a table with columns Metric, Baseline, Result,
  Delta, Target, Verdict, a summary line `<met>/<total with target> targets met`, and the section "Unavailable metrics"
  with reasons
- [ ] **Given** `--baseline` pointing to a missing file or to JSON whose `schema` is not `aidlc-metrics-report/v1` or
  whose `kind` is not `baseline`, or `--targets` with an unknown `operator`, **When** the report runs, **Then** it exits
  2, names the file and the problem on stderr, and writes no file
- [ ] **Given** the finished intent with `events.jsonl` written by the coordinator during construction, **When**
  bolt `process-metrics-report-44ef99e2` runs the command, **Then** the question metrics of the result
  (`questions.count_by_kind`, `questions.latency_shown_s`, `decisions.human_by_level`) have `status: "ok"`, and
  `final.md` and `final.json` are committed on the topic branch before the MR/PR to `dev`
- [ ] **Given** the report without `--targets`, **When** it runs, **Then** every verdict that is not `unavailable` is
  `no-target` and the command exits 0

## Technical Notes

- Builds on the report writer of `baseline-report`; the comparison adds the `comparison[]` block and the verdict
  rules. Operators: `<`, `<=`, `=`, `>=` against `result`; numeric equality uses the value as stored (no rounding).
- If the event log schema of unit `human-interface` differs from the reader written in `execution-question-metrics`,
  this bolt adapts the reader first and adds a fixture test for the final schema.
- This bolt is a `simple-construction-bolt` and runs last in the DAG (`units.md` wave 6), after
  `methodology-docs-guide`; it measures this intent, whose construction ran partly on the old tooling (`units.md`
  Notes), so some git metrics reflect the transition and the report states it in a "Notes" section.
- Baseline median is the reference value for `delta`; min and max are shown in `final.md` for context.
- Documentation of `aidlc-metrics` in `docs/en` and `docs/ru` (CLAUDE.md section 6) is not assigned to any unit yet
  (the `methodology-docs` brief does not list it); this story only produces the report.

## Dependencies

### Requires
- baseline-report (baseline file, targets file, report writer)
- execution-question-metrics
- human-interface / question-event-log (event log written during construction)
- every other bolt of intent parallelisation-44ef99e2 (the measured intent must be complete)

### Enables
- None (closes FR-1)

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Target defined for a metric absent from both baseline and result | entry with `baseline: null`, `result: null`, verdict `unavailable` |
| Baseline aggregate `n/a`, result available | `delta: null`, verdict from target only |
| Target value in another unit than the metric | exit 2, metric named |
| `final.md` already present | overwritten |
| Intent still has bolts not `complete` | report written, Notes section lists the incomplete bolts |

## Out of Scope

- Changing the targets after the baseline checkpoint (requires a new human decision)
- Publishing the report outside the repository
- Documentation pages for `aidlc-metrics`
