---
id: baseline-report
unit: process-metrics
intent: parallelisation-44ef99e2
status: complete
priority: must
created: 2026-10-19T18:15:00.000Z
assigned_bolt: process-metrics-baseline-44ef99e2
implemented: true
---

# Story: baseline-report

## User Story

**As a** developer deciding the targets of NFR "Process"
**I want** `aidlc-metrics report` to produce a baseline report of the last completed intents, stored in this intent
**So that** the targets are fixed from measured values before the git model and the execution model change

## Acceptance Criteria

- [ ] **Given** the repository history, **When** `aidlc-metrics report --intent gate-round-budget-0d16ae8f --intent
  gate-stability-scope-e4146226 --intent git-workflow-followups-ba4ddd98 --intent model-selection --intent
  researcher-agent --out memory-bank/intents/parallelisation-44ef99e2/metrics/baseline.md` runs, **Then** it exits 0
  and writes `baseline.md` and `baseline.json` in `memory-bank/intents/parallelisation-44ef99e2/metrics/`, creating the
  directory when absent
- [ ] **Given** `baseline.json`, **When** it is parsed, **Then** it has `schema: "aidlc-metrics-report/v1"`,
  `kind: "baseline"`, `generated_at`, `sets[]` with one MetricSet (shape of `aidlc-metrics intent --json`) per
  requested intent in the given order, and `aggregate[]` with `min`, `median`, `max` per numeric metric over the sets
  where the metric is `ok`
- [ ] **Given** the baseline of `gate-round-budget-0d16ae8f`, **When** it is read, **Then** it reports
  `git.merge_commits` = 7 (`integrate` 3, `sync` 3, `pr` 1), `git.record_commits` = 3, `git.branches` = 4 and
  `git.worktrees` = 4 (the values recorded in `requirements.md` "Observed")
- [ ] **Given** `baseline.md`, **When** it is read, **Then** it contains a table with one row per metric and one column
  per intent, an aggregate column, and a section "Unavailable metrics" listing every metric with
  `status: "unavailable"` as `<intent>: <metric> - <reason>`; no cell shows a number for an unavailable metric (it shows
  `n/a`)
- [ ] **Given** `baseline.md`, **When** it is read, **Then** it contains a section "Proposed targets" with one row per
  NFR "Process" metric of `requirements.md` (branches per intent, merge commits per isolated bolt, record commits per
  integration, maximum branch name length, wave wall time / sum of bolt times, question latency asked -> shown), each
  with the baseline aggregate, the proposed target and the source metric name
- [ ] **Given** an unknown intent id among the `--intent` options, **When** the command runs, **Then** it exits 3,
  names the id on stderr and writes no file; **Given** no `--intent` or no `--out`, **Then** it exits 2
- [ ] **Given** the report command run twice on the same history, **When** both `baseline.json` outputs are compared
  with `generated_at` removed, **Then** they are identical (deterministic ordering of sets, metrics and keys)
- [ ] **Given** the checkpoint of bolt `process-metrics-baseline-44ef99e2` approved, **When** the bolt completes,
  **Then** `memory-bank/intents/parallelisation-44ef99e2/metrics/targets.yaml` exists with one entry per NFR "Process"
  row (`metric`, `operator` one of `<`, `<=`, `=`, `>=`, `value`, `unit`), and the "Final targets of NFR Process" row of
  the Open Questions table in `requirements.md` is resolved with a reference to that file

## Technical Notes

- `report` reuses the MetricSet builder of `aidlc-metrics intent`; it writes only the two files of `--out`
  (`<stem>.md`, `<stem>.json`) and changes nothing else; files are written atomically
  (`integrations/specsmd/src/shared/fs-atomic.ts`).
- `model-selection` and `researcher-agent` have no `git:` block in `requirements.md` and no git events tables; their
  git metrics come from merge subjects and `work_branch` fields (see `git-process-metrics`), worktree counts are
  `unavailable`. All five have no `events.jsonl`: question metrics are `unavailable` with the reason.
- Reference values for the regression criterion: merges `3ab3687`, `f4d0110`, `2609151` (integrate), `abd2ed0`,
  `a1ef2d7`, `d12f396` (merge dev into), `2c0c3c1` (PR #10); record commits `fb32aa9`, `1002614`, `8b26750`.
- `generated_at` is the only time-dependent field; tests may inject the clock.
- `targets.yaml` is written by the bolt after the checkpoint decision, not by the CLI; `comparison-report` reads it
  with `--targets`.
- The generated files are committed with the bolt; the run command is recorded in the report header so it can be
  repeated.

## Dependencies

### Requires
- git-process-metrics
- execution-question-metrics

### Enables
- comparison-report

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Same intent passed twice | exit 2, duplicate named |
| Metric unavailable in every set | aggregate `n/a`, proposed target marked `no baseline` |
| `--out` path outside the repository work tree | exit 2 |
| `--out` without `.md` suffix | exit 2 |
| Existing `baseline.md` | overwritten |

## Out of Scope

- Comparison with results after the change (story `comparison-report`)
- Charts or HTML output
- Intents older than the five listed
