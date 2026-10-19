---
stage: plan
bolt: process-metrics-baseline-44ef99e2
created: 2026-10-19T19:20:00Z
---

# Plan - process-metrics

## Objective

`aidlc-metrics` CLI with git, execution and question metrics (`intent`, `range`, `report`) and the baseline report
of five recent intents with proposed NFR "Process" targets. Covers stories `git-process-metrics`,
`execution-question-metrics`, `baseline-report`.

## Criteria

Copied verbatim from the stories; edge cases of each story follow its acceptance criteria.

### git-process-metrics

- `git-process-metrics#AC-1`: **Given** the repository after `npm run build` in `integrations/specsmd`, **When** `integrations/specsmd/bin/aidlc-metrics --help` runs, **Then** it exits 0 and lists the commands `intent`, `range`, `report` and the global option `--json`; `integrations/specsmd/package.json` has the bin entry `"aidlc-metrics": "dist/bin/aidlc-metrics.js"`, and the launcher exits 5 with `run "npm ci" at the repository root` on stderr when `dist/bin/aidlc-metrics.js` is missing (same contract as `bin/aidlc-models`)
- `git-process-metrics#AC-2`: **Given** a fixture repository with intent `fx-intent-0000aaaa` whose `requirements.md` has a `git:` block, two bolts (`memory-bank/bolts/<id>/bolt.md` with `intent: fx-intent-0000aaaa` and `git.branch`/`git.worktree`), and the history `merge(fx-intent-0000aaaa): integrate stage inception`, two `merge(fx-intent-0000aaaa): integrate bolt <id>`, two `merge(fx-intent-0000aaaa): merge dev into <topic>`, one `Merge pull request #1 from <owner>/<topic>`, and three `docs(<scope>): record integration of <bolt|stage> <id>` commits, **When** `aidlc-metrics intent fx-intent-0000aaaa --json` runs, **Then** it exits 0 and stdout is one JSON object with `schema: "aidlc-metrics/v1"`, `intent: "fx-intent-0000aaaa"`, `range: null`, `generated_at` (ISO 8601 UTC) and `metrics[]` containing `git.merge_commits` = 6, `git.merge_commits.integrate` = 3, `git.merge_commits.sync` = 2, `git.merge_commits.pr` = 1, `git.record_commits` = 3, `git.record_commits_per_integration` = 1, `git.merge_commits_per_bolt` = 3, each with `status: "ok"` and `reason: null`
- `git-process-metrics#AC-3`: **Given** the same fixture, **When** `aidlc-metrics intent fx-intent-0000aaaa --json` runs, **Then** `git.branches` equals the number of distinct branch names found in the intent `git:` block (`topic_branch`, `inception_branch`, `operations_branch` when non-null), the bolt `git.branch` / `work_branch` fields, the `branch-created` rows of the git events tables and the PR merge subject, `git.branch_name_max_length` equals the character length of the longest of them, and `git.worktrees` equals the number of distinct worktree paths in the `git:` blocks and the git events tables
- `git-process-metrics#AC-4`: **Given** a legacy intent without any `git:` block and without git events tables (shape of `model-selection`), whose merges are `merge(<intent>): integrate bolt <id>`, `merge(<intent>): integrate <topic> with bolt <id>`, `merge(<intent>): integrate dev with ...` and `Merge branch '<topic>' into <bolt-work-branch>`, **When** `aidlc-metrics intent <intent> --json` runs, **Then** the merge and record commit metrics are `ok` (the `integrate <topic> with`, `integrate dev`, `integrate topic into bolt` and `Merge branch '<known branch>' into <known branch>` subjects count as `sync`), branches come from `work_branch` fields and merge subjects, and `git.worktrees` has `status: "unavailable"` with a non-empty `reason` naming the missing source
- `git-process-metrics#AC-5`: **Given** the fixture, **When** `aidlc-metrics range <first-commit>..<last-commit> --json` runs, **Then** the result has `intent: null`, `range: "<first-commit>..<last-commit>"` and the merge and record commit counts of only the commits in that range, attributed per intent under `by_intent` (`{"fx-intent-0000aaaa": {...}}`)
- `git-process-metrics#AC-6`: **Given** an intent id without the directory `memory-bank/intents/<id>/`, or a range whose revision does not resolve, **When** the command runs, **Then** it exits 3 with the id or revision named on stderr and prints nothing on stdout; **Given** a missing argument, an unknown option or a range without `..`, **Then** it exits 2 with a usage message
- `git-process-metrics#AC-7`: **Given** any `intent` or `range` run, **When** it finishes, **Then** `git status --porcelain`, the output of `git for-each-ref` and `git worktree list` are identical to their state before the run (read-only)
- `git-process-metrics#AC-8`: **Given** the run without `--json`, **When** it finishes, **Then** stdout is a human-readable table with one row per metric (name, value, unit, status, reason) and the same values as the JSON output
- `git-process-metrics#EC-1`: Intent with zero bolts -> `git.merge_commits_per_bolt` `unavailable`, reason `no bolts`
- `git-process-metrics#EC-2`: Intent with zero integrate merges -> `git.record_commits_per_integration` `unavailable`, reason `no integrations`
- `git-process-metrics#EC-3`: Merge scoped to the intent with an unknown verb (`integrate plan of bolt <id>`) -> counted in `git.merge_commits.other`, included in `git.merge_commits`
- `git-process-metrics#EC-4`: Bolt branch already deleted -> still counted from `work_branch` / `git.branch` / git events
- `git-process-metrics#EC-5`: Same branch named in several sources -> counted once
- `git-process-metrics#EC-6`: `git:` block with `operations_branch: null` -> null ignored, not counted
- `git-process-metrics#EC-7`: Shallow clone missing part of the range -> exit 3, revision named on stderr

### execution-question-metrics

- `execution-question-metrics#AC-1`: **Given** a fixture intent with three bolts whose `bolt.md` frontmatter has `started`/`completed` A: 10:00-12:00, B: 11:00-13:00, C: 14:00-15:00 (same day, UTC), **When** `aidlc-metrics intent <id> --json` runs, **Then** `exec.bolts` = 3, `exec.max_concurrent_bolts` = 2, `exec.waves` = 2, and `exec.waves_detail` lists the wave `[A, B]` with `wall_s` = 10800, `sum_s` = 14400, `speedup` = 0.75 and the wave `[C]` with `wall_s` = 3600, `sum_s` = 3600, `speedup` = 1
- `execution-question-metrics#AC-2`: **Given** the same fixture, **When** the command runs, **Then** `exec.parallel_speedup` equals the ratio sum(`wall_s`) / sum(`sum_s`) over waves of at least 2 bolts (0.75 here) with `unit: "ratio"`; with no wave of at least 2 bolts it has `status: "unavailable"` and `reason` `no wave with at least 2 bolts`
- `execution-question-metrics#AC-3`: **Given** a bolt of the intent with `started` or `completed` missing or `status` other than `complete`, **When** the command runs, **Then** that bolt is excluded from waves, listed in `exec.excluded_bolts` with the missing field, and the other bolts are still measured
- `execution-question-metrics#AC-4`: **Given** run records in `memory-bank/bolts/<bolt>/model-runs.jsonl` and `memory-bank/intents/<intent>/model-runs.jsonl` (schema of `integrations/specsmd/src/models/runs/types.ts`), **When** the command runs, **Then** `exec.runs_by_executor` has `status: "ok"` and the counts per `executor` (`orca`, `subagent`, `session`) of the records of the intent's bolts; with no run record file it is `unavailable` with `reason` `no run records`; a malformed line is skipped and counted in `exec.runs_skipped_lines`
- `execution-question-metrics#AC-5`: **Given** a fixture intent without `memory-bank/intents/<intent>/events.jsonl`, **When** the command runs, **Then** every question metric (`questions.count_by_kind`, `questions.latency_shown_s`, `questions.latency_answered_s`, `questions.worker_idle_s`, `decisions.human_by_level`) has `status: "unavailable"` and `reason` `event log memory-bank/intents/<intent>/events.jsonl not found`, and the exit code is 0
- `execution-question-metrics#AC-6`: **Given** an `events.jsonl` with question events of kinds `checkpoint` (2) and `procedural` (1) carrying `asked_at`, `shown_at`, `answered_at` 30 s and 90 s apart in a fixed fixture, **When** the command runs, **Then** `questions.count_by_kind` = `{"checkpoint": 2, "procedural": 1}`, `questions.latency_shown_s` and `questions.latency_answered_s` report `p50` and `max` in seconds, `questions.worker_idle_s` is the sum of `answered_at - asked_at`, and a question without `answered_at` is counted in `questions.pending` and excluded from latencies
- `execution-question-metrics#AC-7`: **Given** decision records in `events.jsonl` with `decided_by: human|coordinator` and `level: supervised|assisted|autonomous`, **When** the command runs, **Then** `decisions.human_by_level` counts the human decisions per level and `decisions.coordinator_by_level` the coordinator decisions per level
- `execution-question-metrics#AC-8`: **Given** `events.jsonl` with a line that is not valid JSON or a record whose type is unknown, **When** the command runs, **Then** the line is skipped, counted in `questions.skipped_lines`, and the command exits 0
- `execution-question-metrics#EC-1`: `completed` earlier than `started` -> bolt excluded, listed in `exec.excluded_bolts` with `completed before started`
- `execution-question-metrics#EC-2`: Two bolts touching exactly (A ends when B starts) -> not overlapping: separate waves
- `execution-question-metrics#EC-3`: Single bolt intent -> `exec.max_concurrent_bolts` = 1, `exec.parallel_speedup` `unavailable`
- `execution-question-metrics#EC-4`: Empty `events.jsonl` -> question counts 0 with `status: "ok"`, latencies `unavailable` (`no answered questions`)
- `execution-question-metrics#EC-5`: `shown_at` missing but `answered_at` present -> counted in `latency_answered_s`, excluded from `latency_shown_s`
- `execution-question-metrics#EC-6`: Run record of a bolt of another intent in an intent-level file -> ignored

### baseline-report

- `baseline-report#AC-1`: **Given** the repository history, **When** `aidlc-metrics report --intent gate-round-budget-0d16ae8f --intent gate-stability-scope-e4146226 --intent git-workflow-followups-ba4ddd98 --intent model-selection --intent researcher-agent --out memory-bank/intents/parallelisation-44ef99e2/metrics/baseline.md` runs, **Then** it exits 0 and writes `baseline.md` and `baseline.json` in `memory-bank/intents/parallelisation-44ef99e2/metrics/`, creating the directory when absent
- `baseline-report#AC-2`: **Given** `baseline.json`, **When** it is parsed, **Then** it has `schema: "aidlc-metrics-report/v1"`, `kind: "baseline"`, `generated_at`, `sets[]` with one MetricSet (shape of `aidlc-metrics intent --json`) per requested intent in the given order, and `aggregate[]` with `min`, `median`, `max` per numeric metric over the sets where the metric is `ok`
- `baseline-report#AC-3`: **Given** the baseline of `gate-round-budget-0d16ae8f`, **When** it is read, **Then** it reports `git.merge_commits` = 7 (`integrate` 3, `sync` 3, `pr` 1), `git.record_commits` = 3, `git.branches` = 4 and `git.worktrees` = 4 (the values recorded in `requirements.md` "Observed")
- `baseline-report#AC-4`: **Given** `baseline.md`, **When** it is read, **Then** it contains a table with one row per metric and one column per intent, an aggregate column, and a section "Unavailable metrics" listing every metric with `status: "unavailable"` as `<intent>: <metric> - <reason>`; no cell shows a number for an unavailable metric (it shows `n/a`)
- `baseline-report#AC-5`: **Given** `baseline.md`, **When** it is read, **Then** it contains a section "Proposed targets" with one row per NFR "Process" metric of `requirements.md` (branches per intent, merge commits per isolated bolt, record commits per integration, maximum branch name length, wave wall time / sum of bolt times, question latency asked -> shown), each with the baseline aggregate, the proposed target and the source metric name
- `baseline-report#AC-6`: **Given** an unknown intent id among the `--intent` options, **When** the command runs, **Then** it exits 3, names the id on stderr and writes no file; **Given** no `--intent` or no `--out`, **Then** it exits 2
- `baseline-report#AC-7`: **Given** the report command run twice on the same history, **When** both `baseline.json` outputs are compared with `generated_at` removed, **Then** they are identical (deterministic ordering of sets, metrics and keys)
- `baseline-report#AC-8`: **Given** the checkpoint of bolt `process-metrics-baseline-44ef99e2` approved, **When** the bolt completes, **Then** `memory-bank/intents/parallelisation-44ef99e2/metrics/targets.yaml` exists with one entry per NFR "Process" row (`metric`, `operator` one of `<`, `<=`, `=`, `>=`, `value`, `unit`), and the "Final targets of NFR Process" row of the Open Questions table in `requirements.md` is resolved with a reference to that file
- `baseline-report#EC-1`: Same intent passed twice -> exit 2, duplicate named
- `baseline-report#EC-2`: Metric unavailable in every set -> aggregate `n/a`, proposed target marked `no baseline`
- `baseline-report#EC-3`: `--out` path outside the repository work tree -> exit 2
- `baseline-report#EC-4`: `--out` without `.md` suffix -> exit 2
- `baseline-report#EC-5`: Existing `baseline.md` -> overwritten

## Scope

Profile: `ts`

- `production_globs`: `integrations/specsmd/src/**/*.ts` (profile default) plus the non-source owned paths
  `integrations/specsmd/bin/aidlc-metrics`, `integrations/specsmd/package.json` and
  `memory-bank/intents/parallelisation-44ef99e2/metrics/**` (bolt override in `bolt.md`; the launcher, the single
  `bin` line and the generated baseline files are production output of this bolt).
- `test_globs`: profile defaults (`*.test.ts`, `testdata/**`, `test-helpers.*`, `test/**`, `vitest.config.*`).
  Fixture data, if any, goes to `integrations/specsmd/testdata/process-metrics-baseline-44ef99e2/**`.
- `stub_files` (compile targets; bodies return zero values or throw `NotImplementedError`):
  `src/metrics/types.ts` (MetricSet, Metric, Report types), `src/metrics/cli/main.ts` (`runMetricsCli(argv, io)`),
  `src/metrics/intent-metrics.ts` (MetricSet builder for an intent / a range), `src/metrics/exec/waves.ts` (wave and
  speedup computation), `src/metrics/questions/events.ts` (event log reader), `src/metrics/report/baseline.ts`
  (report builder and markdown renderer), `src/bin/aidlc-metrics.ts`, `bin/aidlc-metrics` (launcher stub).
- Public interfaces touched: CLI `aidlc-metrics intent <id> | range <from>..<to> | report` with `--json`, `--ref`,
  `--intent` (repeatable), `--out`; JSON schemas `aidlc-metrics/v1` and `aidlc-metrics-report/v1`; exit codes
  0/1/2/3/5; the `bin` entry `"aidlc-metrics": "dist/bin/aidlc-metrics.js"` in `integrations/specsmd/package.json`
  (one line only; `bolt-execution-runner` adds its own entry later).

## Planned Traceability

Tests drive the CLI through `runMetricsCli` against fixture repositories created in temp directories (git `init`,
commits with the subjects named in the stories); unit-level tests cover waves, event log reader and report builder.

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `git-process-metrics#AC-1` | `metrics.cli.test.ts :: help`, `launchers.test.ts :: aidlc-metrics launcher` | package.json bin entry, exit 5 launcher |
| `git-process-metrics#AC-2` | `intent-metrics.test.ts :: merge and record counts of fixture` | |
| `git-process-metrics#AC-3` | `intent-metrics.test.ts :: branches, name length, worktrees` | |
| `git-process-metrics#AC-4` | `intent-metrics.test.ts :: legacy intent` | |
| `git-process-metrics#AC-5` | `intent-metrics.test.ts :: range with by_intent` | |
| `git-process-metrics#AC-6` | `metrics.cli.test.ts :: exit 3 and exit 2` | |
| `git-process-metrics#AC-7` | `metrics.cli.test.ts :: read-only` | |
| `git-process-metrics#AC-8` | `metrics.cli.test.ts :: plain table` | |
| `git-process-metrics#EC-1..EC-7` | `intent-metrics.test.ts :: edge cases` | one test per row |
| `execution-question-metrics#AC-1..AC-3` | `waves.test.ts`, `intent-metrics.test.ts :: exec metrics` | |
| `execution-question-metrics#AC-4` | `intent-metrics.test.ts :: run records` | |
| `execution-question-metrics#AC-5..AC-8` | `events.test.ts`, `intent-metrics.test.ts :: question metrics` | |
| `execution-question-metrics#EC-1..EC-6` | `waves.test.ts`, `events.test.ts`, `intent-metrics.test.ts` | |
| `baseline-report#AC-1,2,4,5,6` | `report.test.ts` | fixture repository, deterministic ordering |
| `baseline-report#AC-3` | `baseline-files.test.ts :: committed baseline.json` | reads the committed `baseline.json` (values 7/3/3/1/3/4/4); history-independent |
| `baseline-report#AC-7` | manual | `requirements.md` is outside `owned_paths`; `targets.yaml` is written after the CP-C decision, the row update in `requirements.md` is done by the coordinator |
| `baseline-report#EC-1..EC-5` | `report.test.ts :: edge cases` | |

## Properties

- `execution-question-metrics#AC-2`: For any set of completed bolt intervals, `exec.parallel_speedup` SHALL equal
  sum(`wall_s`) / sum(`sum_s`) over waves of at least 2 bolts and every bolt SHALL belong to exactly one wave.
- `execution-question-metrics#AC-1`: For any set of intervals, `max_concurrent_bolts` SHALL equal the maximum
  clique size of the overlap relation with touching intervals not overlapping.
- `baseline-report#AC-7`: For any two runs on the same history, `baseline.json` without `generated_at` SHALL be
  identical.
- `execution-question-metrics#AC-8`: For any text lines (valid or not), the event log reader SHALL not throw and
  `skipped_lines` SHALL equal the number of unusable lines.

## Security Surface

- Entry points: CLI arguments (`intent` id, `range` revisions, `--ref`, `--intent`, `--out`); `events.jsonl`,
  `model-runs.jsonl`, `bolt.md`/`requirements.md` frontmatter and git history as untrusted input text.
- Trust boundaries: revision strings reach `git log`; intent ids and branch names become paths
  (`memory-bank/intents/<id>/`).
- Sinks: `git` child processes (argument arrays, no shell; revisions starting with `-` must be refused); file write
  of `--out` and its `.json` sibling (inside the work tree only, `.md` suffix required, atomic).
- Not applicable: network, credentials.

## Loop Overrides

| Key | Value | Reason |
|-----|-------|--------|
| `production_globs` | add `bin/aidlc-metrics`, `package.json`, `metrics/**` of the intent | launcher, bin entry and generated baseline are bolt outputs outside `src/**` |
| `stub_files` | 8 files listed under Scope | the gate reads stubs from the bolt override at `init` |

## Loop budget

- `max_rounds`: 3 (project default kept)
- `max_extra_rounds`: 1 (project default kept)
- Justification: medium complexity (score 8), one new read-only CLI of about 700 lines with no persistence beyond
  two atomic report files; 3 rounds fit the security surface (revision strings to `git`, output path validation).

## Prior Decisions

`memory-bank/standards/decision-index.md` does not exist: none. Inception-log Checkpoint 3 decisions are binding
(question metrics `unavailable` without `events.jsonl`; NFR "Process" targets proposed at CP-C).
