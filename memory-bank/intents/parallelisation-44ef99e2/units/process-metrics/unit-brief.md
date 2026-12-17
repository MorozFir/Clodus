---
unit: process-metrics
intent: parallelisation-44ef99e2
phase: inception
status: complete
unit_type: cli
default_bolt_type: tdd-verified-construction-bolt
created: 2026-10-19T18:10:00.000Z
updated: 2026-10-19T18:10:00.000Z
---

# Unit Brief: process-metrics

## Purpose

Measure the development process from facts so that the targets of NFR "Process" are set from a baseline and the result
of the intent is compared with it.

## Scope

### In Scope
- `aidlc-metrics` CLI (`integrations/specsmd/src/metrics/`, bin launcher, package.json bin entry)
- Git metrics: branches per intent, merge commits (integrate, sync "merge dev", PR) and record commits per bolt,
  maximum branch name length, worktrees created (from `git:` blocks and logs)
- Execution metrics: bolts run concurrently, wave wall time vs sum of bolt times, from bolt `started`/`completed` and
  run records (`aidlc-models record`)
- Question metrics: count by kind, latency asked -> shown -> answered, worker idle time, human interactions per
  autonomy level, from the coordinator event log (format defined by `human-interface`; absent today -> `unavailable`)
- Baseline report of the last completed intents; final comparison report

### Out of Scope
- Event log format (owned by `human-interface`), dashboards, remote CI data

## Assigned Requirements

| FR | Requirement | Priority |
|----|-------------|----------|
| FR-1 | Measurement baseline and metrics | Must |

## Domain Concepts

### Key Entities
| Entity | Description | Attributes |
|--------|-------------|------------|
| MetricSet | metrics of one intent or history range | intent, range, metrics[], generated_at |
| Metric | one measured value | name, value, unit, source, status (`ok` / `unavailable`), reason |
| Report | markdown + JSON rendering of one or more MetricSets | baseline or comparison, targets |

### Key Operations
| Operation | Description | Inputs | Outputs |
|-----------|-------------|--------|---------|
| `aidlc-metrics intent <id>` | metrics of one intent | intent id, `--json` | MetricSet |
| `aidlc-metrics range <from>..<to>` | metrics of a commit range | revision range | MetricSet |
| `aidlc-metrics report` | baseline or comparison report | intents, `--baseline <file>` | Report file |

## Story Summary

| Metric | Count |
|--------|-------|
| Total Stories | 4 |
| Must Have | 4 |

### Stories

| Story ID | Title | Priority | Status |
|----------|-------|----------|--------|
| git-process-metrics | Git process metrics of an intent | Must | Planned |
| execution-question-metrics | Execution and question metrics | Must | Planned |
| baseline-report | Baseline report of recent intents | Must | Planned |
| comparison-report | Comparison report after the intent | Must | Planned |

## Dependencies

### Depends On
| Unit | Reason |
|------|--------|
| human-interface | event log format for question metrics (report bolt only) |
| all units | final comparison report measures the finished intent |

## Constraints

- Read-only over git and memory-bank; never modifies history.
- Legacy intents without `git:` blocks and old branch names are measured from merge commit subjects
  (`integrate bolt <id>`, `integrate stage`, `merge dev into`).
- Bilingual code comments (CLAUDE.md section 5).

## Success Criteria

- [ ] Baseline for `gate-round-budget-0d16ae8f`, `gate-stability-scope-e4146226`, `git-workflow-followups-ba4ddd98`,
      `model-selection`, `researcher-agent` stored in `memory-bank/intents/parallelisation-44ef99e2/metrics/`
- [ ] Unavailable metrics marked with reason
- [ ] Comparison report at the end of the intent

## Bolt Suggestions

| Bolt | Type | Stories |
|------|------|---------|
| process-metrics-baseline-44ef99e2 | tdd-verified-construction-bolt | git-process-metrics, execution-question-metrics, baseline-report |
| process-metrics-report-44ef99e2 | simple-construction-bolt | comparison-report |
