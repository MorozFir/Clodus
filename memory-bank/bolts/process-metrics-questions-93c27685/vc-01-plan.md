---
stage: plan
bolt: process-metrics-questions-93c27685
created: 2026-11-03T04:10:00Z
---

# Plan - process-metrics

## Objective

Make question latency measurable end to end: the reader of `aidlc-metrics` folds the `question`, `shown` and `answered` lines that `aidlc-run ask`/`inbox`/`answer` write, through one record schema. Fix the deferred accuracy defects of `aidlc-metrics` and settle every one of the 20 listed `process-metrics-baseline` findings as `fixed`, `already closed` or `accepted`. Stories: `question-events-end-to-end`, `metrics-accuracy-fixes`.

## Criteria

### question-events-end-to-end

- `question-events-end-to-end#AC-1`: **Given** a question asked, shown and answered through `aidlc-run`, **When** `aidlc-metrics intent` runs, **Then** the report shows its latency (end-to-end test from ask to report)
- `question-events-end-to-end#AC-2`: **Given** the writer emits `shown` and `answered` lines, **When** the reader parses them, **Then** the reader and writer agree on the record shape (one schema)
- Edge cases: `none`

### metrics-accuracy-fixes

- `metrics-accuracy-fixes#AC-1`: **Given** an error in a reader, **When** it occurs, **Then** it is reported, not swallowed
- `metrics-accuracy-fixes#AC-2`: **Given** local-time timestamps, a shallow clone, merge subjects with a branch name, symlinked inputs and unrounded durations, **When** metrics are computed, **Then** time is parsed as UTC or refused, a shallow clone is reported as a named limit, attribution matches the branch, symlinks are refused and durations are rounded
- `metrics-accuracy-fixes#AC-3`: **Given** the 20 process-metrics-baseline findings, **When** the unit is settled, **Then** every listed finding id ends in exactly one of `fixed` (a repro test that failed before passes after), `already closed` (the closing test is named) or `accepted` (documented limit with rationale), recorded in the implementation notes of the owning bolt
- Edge cases: `none`

## Scope

Profile: `ts`

- `production_globs`: `integrations/specsmd/src/**/*.ts`; the bolt writes only `integrations/specsmd/src/metrics/**` (owned paths).
- `test_globs`: profile defaults; the bolt writes tests below `integrations/specsmd/src/metrics/**` and fixtures below `integrations/specsmd/testdata/process-metrics-questions-93c27685/**`.
- `stub_files`: none. Every module under test exists; the red gate accepts assertion failures.
- Public interfaces touched: `readEventLog` (`metrics/questions/events.ts`), `eventLogMetrics` (`metrics/question-metrics.ts`), `readLog` (`metrics/git-history.ts`), `readAllBolts`/`readIntent`/`readOptionalText` (`metrics/intent-data.ts`), `assertIntentExists` (`metrics/intent-metrics.ts`), `waveMetrics`/`runRecordMetrics` (`metrics/exec-metrics.ts`), `attributeCommits`/`layoutMetrics` (`metrics/git-metrics.ts`); the metric set of `aidlc-metrics intent --json`; the exit-3 refusals of `aidlc-metrics`.

### Design decisions

1. One schema: `readEventLog` folds the question lines with `foldLog` of `src/run/questions/log.ts` (the writer-side reader); the inline `shown_at`/`answered_at` form of the old reader is dropped. A question line has `asked_at`; `shown` and `answered` lines have `at`. A question without a kind counts under kind `unclassified`.
2. A question whose asked/shown/answered times are unparseable or inverted is not dropped silently: it is counted in `questions.skipped_lines`.
3. Frontmatter times without an offset are read as UTC (bolt `started`/`completed`, question times).
4. A reader error other than a missing file is refused with exit 3 naming the path and the cause (`MetricsRefusalError`); an unparseable bolt or requirements document is refused naming the file.
5. A shallow clone is refused only when the requested range reaches a commit of `<git-dir>/shallow`; otherwise the range is complete and is measured.
6. `integrate <branch> with` names `<branch>` as a mentioned branch unless it is the placeholder `topic`.
7. A symlinked run record, event log or bolt document is refused (exit 3 naming the path).
8. Latency and `questions.worker_idle_s` are whole seconds (rounded); wave and run record reads address the bolt by its directory name.
9. Declared worktree paths are compared as resolved absolute paths (relative and absolute spelling of one path count once).

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `question-events-end-to-end#AC-1` | `integrations/specsmd/src/metrics/questions/question-events-end-to-end.test.ts` :: ask, inbox and answer through `aidlc-run` give question latency in `aidlc-metrics intent` | real writer commands in a temporary repository, real `aidlc-metrics intent` run |
| `question-events-end-to-end#AC-2` | `integrations/specsmd/src/metrics/questions/events.test.ts` :: folds `shown` and `answered` lines of the writer into asked, shown and answered times; same file: every line shape that the writer appends parses to the same state as `foldLog` | writer lines produced by `src/run/questions/test-helpers.ts` |
| `metrics-accuracy-fixes#AC-1` | `integrations/specsmd/src/metrics/metrics-accuracy.test.ts` :: reader errors are reported (stat error of an intent directory, unreadable event log, unparseable bolt frontmatter, question with inverted times) | one test per swallowed error |
| `metrics-accuracy-fixes#AC-2` | `integrations/specsmd/src/metrics/metrics-accuracy.test.ts` :: time without offset is read as UTC; shallow clone with a complete range is measured and with an incomplete range is refused naming the limit; `integrate <branch> with` counts the branch; symlinked inputs are refused; durations are whole seconds; relative and absolute worktree are one | one test per clause |
| `metrics-accuracy-fixes#AC-3` | `integrations/specsmd/src/metrics/metrics-accuracy.test.ts` :: one repro test per finding settled `fixed`; findings settled `already closed` or `accepted` name their closing test or limit in `vc-03-implementation-notes.md` | table of the 20 ids below |

### Triage of the 20 findings (against the topic branch code)

| Finding | Subject | Planned settlement |
|---------|---------|--------------------|
| f-85351b7b6bff | reader expects inline times, writer appends lines | fixed (decision 1) |
| f-0156446c7508 | question with bad times vanishes | fixed (decision 2) |
| f-00f18a5680dc | any stat error reported as "does not exist" | fixed (decision 4) |
| f-09a23d053104 | unparseable frontmatter disappears | fixed (decision 4) |
| f-23bcb75a7b24 | plain table test compares only numbers | fixed by test (the table cells are compared with the JSON values) |
| f-27940cb705f4 | zero-duration bolts excluded from waves | accepted: the bolt is listed in `exec.excluded_bolts` with the reason `zero duration` |
| f-38597aae7e78 | bolt time without offset read as local | fixed (decision 3) |
| f-6aa814cb55d1 | every run in a shallow clone refused | fixed (decision 5) |
| f-6cf6274b9123 | `integrate <branch> with` drops the branch | fixed (decision 6) |
| f-78224eed6317 | built entry and launcher never run together | accepted: the test lives in `src/shared/launchers.test.ts`, outside the owned paths of the unit |
| f-7933983ba3ca | `git.branches` also counts merge-subject names | accepted: documented, merge subjects name branches that no document declares any more |
| f-81da41116a16 | relative and absolute worktree counted twice | fixed (decision 9) |
| f-93ebe9161085 | median of an even number of sets untested | already closed or fixed by test; checked at stage 3 |
| f-998c545aa170 | proposed targets ignore NFR target text | accepted: superseded by `metrics/targets.yaml` and the comparison report |
| f-aa5d534ab13b | durations fractional | fixed (decision 8) |
| f-bc3f94193f0a | run records looked up by frontmatter id | fixed (decision 8) |
| f-cab94e13b1f0 | PR merges attributed by global branch owner | accepted: documented limit of the attribution by branch owner |
| f-d398ce67bae4 | symlinked inputs read | fixed (decision 7) |
| f-e447a073cf45 | duplicate of f-6aa814cb55d1 | fixed with f-6aa814cb55d1 |
| f-f69adb3519e6 | duplicate of f-6cf6274b9123 | fixed with f-6cf6274b9123 |

## Properties

- `metrics-accuracy-fixes#AC-2`: For any question that is asked, shown and answered at times t1 <= t2 <= t3 as the writer appends them, `readEventLog` SHALL return asked, shown and answered times equal to t1, t2 and t3.
- `metrics-accuracy-fixes#AC-2`: For any frontmatter time string without an offset, the parsed instant SHALL equal the instant of the same string with the suffix `Z`.
- `metrics-accuracy-fixes#AC-2`: For any set of valid latencies, every reported duration SHALL be an integer number of seconds.

## Security Surface

- Entry points: `aidlc-metrics intent|range|report` arguments; files `memory-bank/bolts/*/bolt.md`, `memory-bank/intents/<id>/{requirements.md,events.jsonl,*.md}`, run record files, all read from the work tree.
- Trust boundaries: file content of the repository (may come from a branch under review) crosses into the metrics reader; a symlink in the work tree can point outside it.
- Sinks: stdout/JSON report, `report --out` file writes (unchanged), error messages naming paths.
- Not applicable: none.

## Loop Settings

- Review: one review round after the green gate, at the end of the bolt (`loop.rule_version` 2 of the snapshot)
- `max_fix_passes`: 1 (project default kept)
- Justification: 5 criteria, small TypeScript changes inside one module tree, read-only CLI without network access; the default single fix pass suffices.

## Loop Overrides

none

## Prior Decisions

`memory-bank/standards/decision-index.md` does not exist. The settlement rule of `requirements.md` (FR-10) constrains the implementation notes.
