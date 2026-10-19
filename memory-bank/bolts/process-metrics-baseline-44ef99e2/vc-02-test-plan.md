---
stage: test
bolt: process-metrics-baseline-44ef99e2
created: 2026-10-19T21:58:00Z
---

# Test Plan - process-metrics

## Summary

72 tests in 8 files: 68 example tests and 4 property tests (fast-check). 7 files are new under
`integrations/specsmd/src/metrics/`, and 4 tests are added to `integrations/specsmd/src/shared/launchers.test.ts`
in a new `describe("aidlc-metrics launcher")` block. The existing tests of that file are unchanged.

- The CLI tests call `runMetricsCli(argv, io, { now })` in process with a `CliIo` `{stdout, stderr, env, cwd}`.
  The clock is fixed at `2026-10-19T12:00:00.000Z`, so `generated_at` is checked as an exact instant.
- The fixture repositories are built in temp dirs by `src/metrics/test-helpers.ts`. `makeFixtureRepo()` builds one
  repository on branch `dev` with four intents and real merge commits:
  - `fx-legacy`: no `git:` block and no git events. Its history is integrate bolt x2, `integrate dev with ...`,
    `integrate <topic> with bolt`, `Merge branch '<topic>' into <bolt branch>`, `integrate topic into bolt`, and
    PR #2.
  - `fx-intent-0000aaaa`: `git:` block, two bolts and git events tables. Its history is integrate stage inception,
    integrate bolt x2, three `record integration` commits, a `record stage plan` noise commit, `merge dev into` x2
    and PR #1.
  - `fx-other-0000bbbb`: integrated on `dev` and brought into the topic by the sync merges.
  - `fx-exec-0000dddd`: bolts A 10:00-12:00, B 11:00-13:00 and C 14:00-15:00.
- `makeMinimalRepo(files)` builds single-commit repositories for the execution, run record and question fixtures.
  Run records are valid `aidlc-model-run/v1` lines, built and checked with `validateRunRecord` and
  `serializeRunRecord`.
- The baseline-report#AC-3 test reads the committed
  `memory-bank/intents/parallelisation-44ef99e2/metrics/baseline.json`. It does not depend on history.
- All 72 tests fail against the stubs for an accepted reason: 64 raise `NotImplementedError`, and 8 fail on an
  assertion (the launcher stub, the missing bin entry, the committed baseline files that do not exist yet). The
  property tests use `includeErrorInReport: true`, so the sentinel appears in their failure text.
- Deviation from the plan table: the plan marks `baseline-report#AC-7` as manual, but gives the reason that belongs
  to `baseline-report#AC-8` (`targets.yaml` and the `requirements.md` row). AC-7 (deterministic `baseline.json`)
  can be automated and is covered by an example test and a property. AC-8 is the manual criterion.

## Tests

- `integrations/specsmd/src/metrics/intent-metrics.test.ts` - git metrics of `intent` and `range`:
  - merge and record counts, and `--ref`
  - branches, maximum name length and worktrees
  - legacy intent
  - range `by_intent`
  - edge cases: zero bolts, zero integrations, unknown verb, deleted branch, duplicate sources, null operations
    branch
  - git-process-metrics#AC-2..AC-5, EC-1..EC-6
- `integrations/specsmd/src/metrics/cli/metrics-cli.test.ts` - help, exit 3 (unknown intent, unresolved revision,
  with and without `--json`), exit 2 usage, shallow clone, read-only state, plain table against JSON values -
  git-process-metrics#AC-1, AC-6, AC-7, AC-8, EC-7
- `integrations/specsmd/src/shared/launchers.test.ts` (block `aidlc-metrics launcher`) - launcher file, bin entry and
  entry file, exit 5 with the install hint without dist, exec of dist with arguments and exit code -
  git-process-metrics#AC-1
- `integrations/specsmd/src/metrics/exec-question-metrics.test.ts` - waves, concurrency, speedup and exclusions
  through the CLI; run records per executor; question and decision metrics; skipped lines -
  execution-question-metrics#AC-1..AC-8, EC-1..EC-6
- `integrations/specsmd/src/metrics/exec/waves.test.ts` - `analyseWaves` examples and two properties -
  execution-question-metrics#AC-1, AC-2, EC-2, EC-3
- `integrations/specsmd/src/metrics/questions/events.test.ts` - `readEventLog` examples and one property -
  execution-question-metrics#AC-6, AC-7, AC-8, EC-4, EC-5
- `integrations/specsmd/src/metrics/report/report.test.ts`:
  - report files and directory creation, with nothing else written
  - `baseline.json` schema, order of the sets and equality with `intent --json`
  - aggregate over ok sets
  - markdown table, `n/a` cells, "Unavailable metrics" and "Proposed targets"
  - refusals and overwrite
  - determinism example and property
  - baseline-report#AC-1, AC-2, AC-4..AC-7, EC-1..EC-5
- `integrations/specsmd/src/metrics/report/baseline-files.test.ts` - committed `baseline.md` and `baseline.json`:
  the five intents in order, the observed values of `gate-round-budget-0d16ae8f`, unavailable worktrees of the
  legacy intents and question metrics, and proposed targets - baseline-report#AC-1..AC-5
- `integrations/specsmd/src/metrics/test-helpers.ts` - fixture builders (`makeFixtureRepo`, `makeMinimalRepo`,
  `requirementsMd`, `boltMd`, `gitEventsLog`, `execIntentFiles`, `runRecordLine`, `questionLine`, `decisionLine`) and
  the runner (`runMetrics`, `runJson`, `metricOf`, `okValue`)

## Stubs

- `integrations/specsmd/src/metrics/types.ts` - full types: `Metric`, `MetricSet` (`by_intent` for ranges),
  `WaveDetail`, `ExcludedBolt`, `LatencySummary`, `AggregateEntry`, `ProposedTarget`, `BaselineReport`, schema
  constants. Also holds the `NotImplementedError` sentinel class used by the stubs.
- `integrations/specsmd/src/metrics/cli/main.ts` - `runMetricsCli(argv, io?, { now? })`; throws
  `NotImplementedError`
- `integrations/specsmd/src/metrics/intent-metrics.ts` - `buildIntentMetrics(intent, options)` and
  `buildRangeMetrics(range, options)`; throw `NotImplementedError`
- `integrations/specsmd/src/metrics/exec/waves.ts` - `BoltInterval`, `WaveAnalysis`, `analyseWaves(intervals)`;
  throws `NotImplementedError`
- `integrations/specsmd/src/metrics/questions/events.ts` - `QuestionEntry`, `DecisionEntry`, `EventLog`,
  `readEventLog(text)`; throws `NotImplementedError`
- `integrations/specsmd/src/metrics/report/baseline.ts` - `buildBaselineReport(sets, options)`,
  `renderBaselineJson(report)`, `renderBaselineMarkdown(report)`; throw `NotImplementedError`
- `integrations/specsmd/src/bin/aidlc-metrics.ts` - entry wiring: `process.exitCode = await runMetricsCli(argv)`
- `integrations/specsmd/bin/aidlc-metrics` - launcher stub (mode 0755); prints `NotImplementedError` on stderr and
  exits 1

## Traceability

The gates read exactly one fenced block with the info string `yaml aidlc-traceability` from this file, so keep a
single block and keep its keys unchanged. Test ids are `<file>::<full test name>`: the vitest full name joins the
describe and test titles with ` > `.

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "git-process-metrics#AC-1":
    tests:
      - "integrations/specsmd/src/metrics/cli/metrics-cli.test.ts::aidlc-metrics help > exits 0 and lists the commands intent, range, report and the global option json"
      - "integrations/specsmd/src/shared/launchers.test.ts::aidlc-metrics launcher > is an executable POSIX sh script named aidlc-metrics with the install hint"
      - "integrations/specsmd/src/shared/launchers.test.ts::aidlc-metrics launcher > has the bin entry dist/bin/aidlc-metrics.js and an entry file that runs runMetricsCli"
      - "integrations/specsmd/src/shared/launchers.test.ts::aidlc-metrics launcher > prints the install hint and exits 5 when dist/bin/aidlc-metrics.js is missing"
      - "integrations/specsmd/src/shared/launchers.test.ts::aidlc-metrics launcher > execs dist/bin/aidlc-metrics.js with arguments unchanged and passes its exit code through"
  "git-process-metrics#AC-2":
    tests:
      - "integrations/specsmd/src/metrics/intent-metrics.test.ts::aidlc-metrics intent git metrics > reports merge and record counts of the fixture intent as ok metrics"
      - "integrations/specsmd/src/metrics/intent-metrics.test.ts::aidlc-metrics intent git metrics > counts only the history reachable from the ref option"
  "git-process-metrics#AC-3":
    tests:
      - "integrations/specsmd/src/metrics/intent-metrics.test.ts::aidlc-metrics intent git metrics > counts distinct branches, the longest branch name and distinct worktrees of all sources"
      - "integrations/specsmd/src/metrics/intent-metrics.test.ts::aidlc-metrics intent git metrics > counts a non-null operations branch of the git block"
  "git-process-metrics#AC-4":
    tests:
      - "integrations/specsmd/src/metrics/intent-metrics.test.ts::aidlc-metrics intent git metrics > measures a legacy intent from merge subjects and work branches and marks worktrees unavailable"
  "git-process-metrics#AC-5":
    tests:
      - "integrations/specsmd/src/metrics/intent-metrics.test.ts::aidlc-metrics range git metrics > attributes the merge and record counts of only the commits in the range per intent"
  "git-process-metrics#AC-6":
    tests:
      - "integrations/specsmd/src/metrics/cli/metrics-cli.test.ts::aidlc-metrics exit codes > exits 3 for an unknown intent or an unresolved revision and prints nothing on stdout"
      - "integrations/specsmd/src/metrics/cli/metrics-cli.test.ts::aidlc-metrics exit codes > exits 2 with a usage message for a missing argument, an unknown option or a range without two dots"
  "git-process-metrics#AC-7":
    tests:
      - "integrations/specsmd/src/metrics/cli/metrics-cli.test.ts::aidlc-metrics read-only runs > leaves git status, refs and worktrees unchanged after intent and range runs"
  "git-process-metrics#AC-8":
    tests:
      - "integrations/specsmd/src/metrics/cli/metrics-cli.test.ts::aidlc-metrics plain output > prints one table row per metric with the values of the JSON output"
  "git-process-metrics#EC-1":
    tests:
      - "integrations/specsmd/src/metrics/intent-metrics.test.ts::aidlc-metrics git metrics edge cases > marks merge commits per bolt unavailable for an intent with zero bolts"
  "git-process-metrics#EC-2":
    tests:
      - "integrations/specsmd/src/metrics/intent-metrics.test.ts::aidlc-metrics git metrics edge cases > marks record commits per integration unavailable for an intent with zero integrate merges"
  "git-process-metrics#EC-3":
    tests:
      - "integrations/specsmd/src/metrics/intent-metrics.test.ts::aidlc-metrics git metrics edge cases > counts a scoped merge with an unknown verb as other and in the total"
  "git-process-metrics#EC-4":
    tests:
      - "integrations/specsmd/src/metrics/intent-metrics.test.ts::aidlc-metrics git metrics edge cases > counts a deleted bolt branch from each source that still names it"
      - "integrations/specsmd/src/metrics/intent-metrics.test.ts::aidlc-metrics git metrics edge cases > does not depend on whether the bolt branch still exists"
  "git-process-metrics#EC-5":
    tests:
      - "integrations/specsmd/src/metrics/intent-metrics.test.ts::aidlc-metrics git metrics edge cases > counts a branch named in several sources once"
  "git-process-metrics#EC-6":
    tests:
      - "integrations/specsmd/src/metrics/intent-metrics.test.ts::aidlc-metrics git metrics edge cases > ignores a null operations branch of the git block"
  "git-process-metrics#EC-7":
    tests:
      - "integrations/specsmd/src/metrics/cli/metrics-cli.test.ts::aidlc-metrics exit codes > exits 3 naming the revision when a shallow clone misses part of the range"
  "execution-question-metrics#AC-1":
    tests:
      - "integrations/specsmd/src/metrics/exec-question-metrics.test.ts::aidlc-metrics execution metrics > reports bolts, maximum concurrency and the two waves of the story fixture"
      - "integrations/specsmd/src/metrics/exec/waves.test.ts::analyseWaves > finds the waves A with B and C of the story fixture with wall and sum times"
  "execution-question-metrics#AC-2":
    tests:
      - "integrations/specsmd/src/metrics/exec-question-metrics.test.ts::aidlc-metrics execution metrics > reports the parallel speedup as a ratio over waves of at least 2 bolts"
      - "integrations/specsmd/src/metrics/exec-question-metrics.test.ts::aidlc-metrics execution metrics > marks the parallel speedup unavailable without a wave of at least 2 bolts"
      - "integrations/specsmd/src/metrics/exec/waves.test.ts::analyseWaves > computes the parallel speedup over all waves of at least 2 bolts only"
      - "integrations/specsmd/src/metrics/exec/waves.test.ts::analyseWaves > returns no parallel speedup without a wave of at least 2 bolts"
  "execution-question-metrics#AC-3":
    tests:
      - "integrations/specsmd/src/metrics/exec-question-metrics.test.ts::aidlc-metrics execution metrics > excludes bolts with a missing time or a status other than complete and still measures the others"
  "execution-question-metrics#AC-4":
    tests:
      - "integrations/specsmd/src/metrics/exec-question-metrics.test.ts::aidlc-metrics run record metrics > counts the run records of the intent per executor and the skipped malformed lines"
      - "integrations/specsmd/src/metrics/exec-question-metrics.test.ts::aidlc-metrics run record metrics > marks runs by executor unavailable without any run record file"
  "execution-question-metrics#AC-5":
    tests:
      - "integrations/specsmd/src/metrics/exec-question-metrics.test.ts::aidlc-metrics question metrics > marks every question metric unavailable without an event log and exits 0"
  "execution-question-metrics#AC-6":
    tests:
      - "integrations/specsmd/src/metrics/exec-question-metrics.test.ts::aidlc-metrics question metrics > reports counts by kind, latency p50 and max, and worker idle time of answered questions"
      - "integrations/specsmd/src/metrics/exec-question-metrics.test.ts::aidlc-metrics question metrics > counts a question without answered_at as pending and leaves it out of the latencies"
      - "integrations/specsmd/src/metrics/questions/events.test.ts::readEventLog > reads question records with kind and ask, show and answer times"
  "execution-question-metrics#AC-7":
    tests:
      - "integrations/specsmd/src/metrics/exec-question-metrics.test.ts::aidlc-metrics question metrics > counts human and coordinator decisions per autonomy level"
      - "integrations/specsmd/src/metrics/questions/events.test.ts::readEventLog > reads decision records with decided_by and level"
  "execution-question-metrics#AC-8":
    tests:
      - "integrations/specsmd/src/metrics/exec-question-metrics.test.ts::aidlc-metrics question metrics > skips a line that is not JSON and a record of unknown type, counts them and exits 0"
      - "integrations/specsmd/src/metrics/questions/events.test.ts::readEventLog > skips and counts a line that is not JSON and a record of unknown type"
  "execution-question-metrics#EC-1":
    tests:
      - "integrations/specsmd/src/metrics/exec-question-metrics.test.ts::aidlc-metrics execution metrics > excludes a bolt completed before it started"
  "execution-question-metrics#EC-2":
    tests:
      - "integrations/specsmd/src/metrics/exec-question-metrics.test.ts::aidlc-metrics execution metrics > puts two bolts that only touch into separate waves"
      - "integrations/specsmd/src/metrics/exec/waves.test.ts::analyseWaves > keeps two intervals that only touch in separate waves"
  "execution-question-metrics#EC-3":
    tests:
      - "integrations/specsmd/src/metrics/exec-question-metrics.test.ts::aidlc-metrics execution metrics > reports concurrency 1 and an unavailable speedup for a single bolt intent"
      - "integrations/specsmd/src/metrics/exec/waves.test.ts::analyseWaves > reports concurrency 1 and no speedup for a single interval"
  "execution-question-metrics#EC-4":
    tests:
      - "integrations/specsmd/src/metrics/exec-question-metrics.test.ts::aidlc-metrics question metrics > reports zero counts and unavailable latencies for an empty event log"
      - "integrations/specsmd/src/metrics/questions/events.test.ts::readEventLog > returns empty lists and no skipped lines for an empty log"
  "execution-question-metrics#EC-5":
    tests:
      - "integrations/specsmd/src/metrics/exec-question-metrics.test.ts::aidlc-metrics question metrics > uses a question without shown_at for the answered latency only"
      - "integrations/specsmd/src/metrics/questions/events.test.ts::readEventLog > keeps shown_at null when only answered_at is present"
  "execution-question-metrics#EC-6":
    tests:
      - "integrations/specsmd/src/metrics/exec-question-metrics.test.ts::aidlc-metrics run record metrics > ignores a run record of a bolt of another intent in the intent-level file"
  "baseline-report#AC-1":
    tests:
      - "integrations/specsmd/src/metrics/report/report.test.ts::aidlc-metrics report files > exits 0 and writes baseline.md and baseline.json, creating the directory and nothing else"
      - "integrations/specsmd/src/metrics/report/baseline-files.test.ts::committed baseline of parallelisation-44ef99e2 > has baseline.md and baseline.json with one set per baseline intent in the requested order"
  "baseline-report#AC-2":
    tests:
      - "integrations/specsmd/src/metrics/report/report.test.ts::aidlc-metrics report files > writes baseline.json with the schema, one metric set per intent in the given order and the aggregate"
      - "integrations/specsmd/src/metrics/report/report.test.ts::aidlc-metrics report aggregate > takes min, median and max of a numeric metric over the ok sets only"
      - "integrations/specsmd/src/metrics/report/baseline-files.test.ts::committed baseline of parallelisation-44ef99e2 > has baseline.md and baseline.json with one set per baseline intent in the requested order"
  "baseline-report#AC-3":
    tests:
      - "integrations/specsmd/src/metrics/report/baseline-files.test.ts::committed baseline of parallelisation-44ef99e2 > reports the observed git values of gate-round-budget-0d16ae8f"
  "baseline-report#AC-4":
    tests:
      - "integrations/specsmd/src/metrics/report/report.test.ts::aidlc-metrics report markdown > has a metric table with one row per metric, one column per intent, an aggregate column and n/a for unavailable metrics"
      - "integrations/specsmd/src/metrics/report/report.test.ts::aidlc-metrics report markdown > lists every unavailable metric as intent, metric and reason in the section Unavailable metrics"
      - "integrations/specsmd/src/metrics/report/baseline-files.test.ts::committed baseline of parallelisation-44ef99e2 > lists the worktrees of the legacy intents and the question metrics as unavailable with reasons"
  "baseline-report#AC-5":
    tests:
      - "integrations/specsmd/src/metrics/report/report.test.ts::aidlc-metrics report markdown > proposes one target row per NFR Process metric with the baseline aggregate and the source metric"
      - "integrations/specsmd/src/metrics/report/baseline-files.test.ts::committed baseline of parallelisation-44ef99e2 > proposes a target for each NFR Process metric"
  "baseline-report#AC-6":
    tests:
      - "integrations/specsmd/src/metrics/report/report.test.ts::aidlc-metrics report refusals > exits 3 naming an unknown intent and writes no file"
      - "integrations/specsmd/src/metrics/report/report.test.ts::aidlc-metrics report refusals > exits 2 without an intent option or without an out option"
  "baseline-report#AC-7":
    tests:
      - "integrations/specsmd/src/metrics/report/report.test.ts::aidlc-metrics report determinism > writes the same baseline.json except generated_at when run twice on the same history"
  "baseline-report#AC-8":
    manual: "targets.yaml is written by the bolt after the CP-C decision, not by the CLI, and the Open Questions row of requirements.md is outside owned_paths and is updated by the coordinator; both are checked at CP-C and at bolt completion"
  "baseline-report#EC-1":
    tests:
      - "integrations/specsmd/src/metrics/report/report.test.ts::aidlc-metrics report refusals > exits 2 naming an intent passed twice"
  "baseline-report#EC-2":
    tests:
      - "integrations/specsmd/src/metrics/report/report.test.ts::aidlc-metrics report markdown > shows n/a as aggregate and no baseline as target for a metric unavailable in every set"
  "baseline-report#EC-3":
    tests:
      - "integrations/specsmd/src/metrics/report/report.test.ts::aidlc-metrics report refusals > exits 2 for an out path outside the repository work tree"
  "baseline-report#EC-4":
    tests:
      - "integrations/specsmd/src/metrics/report/report.test.ts::aidlc-metrics report refusals > exits 2 for an out path without the md suffix"
  "baseline-report#EC-5":
    tests:
      - "integrations/specsmd/src/metrics/report/report.test.ts::aidlc-metrics report files > overwrites an existing baseline.md and baseline.json"
properties:
  - { ref: "execution-question-metrics#AC-2", test: "integrations/specsmd/src/metrics/exec/waves.test.ts::analyseWaves > property: waves partition the bolts into overlap components and the speedup is the ratio of their sums" }
  - { ref: "execution-question-metrics#AC-1", test: "integrations/specsmd/src/metrics/exec/waves.test.ts::analyseWaves > property: maximum concurrency equals the largest set of intervals sharing an instant" }
  - { ref: "baseline-report#AC-7", test: "integrations/specsmd/src/metrics/report/report.test.ts::aidlc-metrics report determinism > property: two runs with any intent order and any clocks give the same baseline.json without generated_at" }
  - { ref: "execution-question-metrics#AC-8", test: "integrations/specsmd/src/metrics/questions/events.test.ts::readEventLog > property: never throws and counts exactly the unusable lines" }
  - { ref: "git-process-metrics#AC-7", test: "integrations/specsmd/src/metrics/cli/metrics-cli.test.ts::aidlc-metrics read-only runs property > property: any intent or range run, successful or refused, leaves git status, refs and worktrees unchanged" }
extensions:
  "f-d62ad006e2f8": { tests: ["integrations/specsmd/src/metrics/cli/metrics-cli.test.ts::aidlc-metrics shallow history > exits 3 naming the shallow clone for an intent run and prints nothing on stdout"], epoch: 2 }
  "f-db53ff16d4bf": { tests: ["integrations/specsmd/src/metrics/intent-metrics.test.ts::aidlc-metrics legacy placeholder subjects > counts an integrate topic with subject as sync without adding the placeholder topic to the branches"], epoch: 2 }
  "f-5bcad2160796": { tests: ["integrations/specsmd/src/metrics/cli/metrics-cli.test.ts::aidlc-metrics read-only runs property > property: any intent or range run, successful or refused, leaves git status, refs and worktrees unchanged"], epoch: 2 }
  "f-c07ce01e3d2d": { tests: ["integrations/specsmd/src/metrics/report/report.test.ts::aidlc-metrics report proposed targets > shows in each proposed target row the aggregate of its source metric, a target and the metric name", "integrations/specsmd/src/metrics/report/report.test.ts::aidlc-metrics report proposed targets > records in baseline.json one target per NFR Process metric whose baseline is the aggregate entry of that metric"], epoch: 2 }
  "f-079deddeb0a5": { tests: ["integrations/specsmd/src/metrics/exec-question-metrics.test.ts::aidlc-metrics run record paths > does not read a run record file outside memory-bank/bolts through a bolt id with parent segments"], epoch: 2 }
```

## Properties

- `execution-question-metrics#AC-2`: For any set of completed bolt intervals, `parallel_speedup` SHALL equal
  sum(`wall_s`) / sum(`sum_s`) over waves of at least 2 bolts (`null` without such a wave). Every bolt SHALL belong
  to exactly one wave, the waves SHALL be the connected components of the overlap relation, and `wall_s`, `sum_s`
  and `speedup` SHALL hold for each wave.
  - Test: `integrations/specsmd/src/metrics/exec/waves.test.ts::analyseWaves > property: waves partition the bolts into overlap components and the speedup is the ratio of their sums`
  - Generator: 1-12 intervals in whole seconds (start 0-200 s, duration 1-60 s) with unique ids; the reference is a
    union-find over strict overlap.
- `execution-question-metrics#AC-1`: For any set of intervals, `max_concurrent` SHALL equal the largest number of
  intervals that contain one instant. Touching intervals do not overlap.
  - Test: `integrations/specsmd/src/metrics/exec/waves.test.ts::analyseWaves > property: maximum concurrency equals the largest set of intervals sharing an instant`
  - Generator: same as above; the reference counts the half-open intervals that contain each start point.
- `baseline-report#AC-7`: For any two runs on the same history, `baseline.json` without `generated_at` SHALL be
  identical byte for byte, and the sets SHALL follow the requested order.
  - Test: `integrations/specsmd/src/metrics/report/report.test.ts::aidlc-metrics report determinism > property: two runs with any intent order and any clocks give the same baseline.json without generated_at`
  - Generator: a non-empty shuffled subset of the three fixture intents and two clock instants in 2026-2027; 5 runs
    on one fixture repository.
- `git-process-metrics#AC-7`: For any `intent` run (known or unknown intent, with or without `--ref`, plain or
  `--json`) and any `range` run (resolvable or unresolvable endpoints), successful or refused, `git status
  --porcelain`, `git for-each-ref` and `git worktree list --porcelain` SHALL be identical before and after the run.
  - Test: `integrations/specsmd/src/metrics/cli/metrics-cli.test.ts::aidlc-metrics read-only runs property > property: any intent or range run, successful or refused, leaves git status, refs and worktrees unchanged`
  - Generator: one of the fixture intents or an unknown id with an optional ref (record commit, head or a missing
    branch), or a range of two revisions from the record commits, `HEAD~2`, `HEAD` and a missing branch; plain or
    `--json`; 20 runs on one fixture repository with the bolt branches kept. The exit code SHALL be 0 or 3.
- `execution-question-metrics#AC-8`: For any text lines, valid or not, `readEventLog` SHALL not throw, and
  `skipped_lines` SHALL equal the number of unusable lines.
  - Test: `integrations/specsmd/src/metrics/questions/events.test.ts::readEventLog > property: never throws and counts exactly the unusable lines`
  - Generator: up to 30 lines, each one of the following:
    - a valid question with optional `shown_at`/`answered_at`
    - a valid decision
    - an unusable line: arbitrary text, a JSON scalar or array, or an object of an unknown `type`
  - Expected counts: questions, decisions and skipped lines.

## Manual Criteria

- `baseline-report#AC-8`: `targets.yaml` is written by the bolt after the checkpoint decision, not by the CLI. The
  "Final targets of NFR Process" row of `requirements.md` is outside `owned_paths` and is updated by the
  coordinator. Both are checked at CP-C and at bolt completion.

## Extensions

Fix loop round 1, lock epoch 2.

- `f-d62ad006e2f8` (epoch 2): shallow clone is measured as complete (`git-process-metrics#EC-7`) -
  `integrations/specsmd/src/metrics/cli/metrics-cli.test.ts::aidlc-metrics shallow history > exits 3 naming the shallow clone for an intent run and prints nothing on stdout`
- `f-db53ff16d4bf` (epoch 2): placeholder `topic` of `integrate <topic> with ...` counted as a branch
  (`git-process-metrics#AC-4`) - `integrations/specsmd/src/metrics/intent-metrics.test.ts::aidlc-metrics legacy placeholder subjects > counts an integrate topic with subject as sync without adding the placeholder topic to the branches`
- `f-5bcad2160796` (epoch 2): no property for read-only runs over successful and refused runs
  (`git-process-metrics#AC-7`) - `integrations/specsmd/src/metrics/cli/metrics-cli.test.ts::aidlc-metrics read-only runs property > property: any intent or range run, successful or refused, leaves git status, refs and worktrees unchanged` - not-reproduced: passes on the current code (missing test, no
  current defect)
- `f-c07ce01e3d2d` (epoch 2): weak assertions on the Proposed targets rows (`baseline-report#AC-5`) -
  `integrations/specsmd/src/metrics/report/report.test.ts::aidlc-metrics report proposed targets > shows in each proposed target row the aggregate of its source metric, a target and the metric name`; `integrations/specsmd/src/metrics/report/report.test.ts::aidlc-metrics report proposed targets > records in baseline.json one target per NFR Process metric whose baseline is the aggregate entry of that metric` - not-reproduced: both pass on the current code (weak assertion, no current defect);
  both fail when the aggregate lookup of a target row misses its source metric
- `f-079deddeb0a5` (epoch 2): bolt id from frontmatter escapes `memory-bank/bolts` when the run record path is built
  - `integrations/specsmd/src/metrics/exec-question-metrics.test.ts::aidlc-metrics run record paths > does not read a run record file outside memory-bank/bolts through a bolt id with parent segments`
