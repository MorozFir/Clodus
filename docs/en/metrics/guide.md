# Process metrics

[Русский](../../ru/metrics/guide.md)

## 1. Purpose

This guide describes `aidlc-metrics`, which measures the process of an intent from the repository itself: the history of
git, the front matter of the bolts, the run records and the event log of questions and decisions. The metrics show how
many merge commits, branches and worktrees an intent produced, how parallel the execution was, and how long questions
waited. The baseline report puts several intents side by side so that a change of the process can be compared with
the previous state.

## 2. Components

| Component | Location | Role |
|-----------|----------|------|
| Command | `integrations/specsmd/bin/aidlc-metrics` | `intent`, `range`, `report` |
| Sources | `integrations/specsmd/src/metrics/` | `git-metrics`, `exec-metrics`, `question-metrics`, `intent-metrics`, `report/baseline`, `cli/` |
| Inputs | git history, `memory-bank/bolts/<bolt-id>/bolt.md`, run records, `memory-bank/intents/<intent-id>/events.jsonl` | Data read by the metrics |
| Reports | `memory-bank/intents/<intent-id>/metrics/` | `baseline.md`, `baseline.json` and the target file stored with an intent |

`aidlc-metrics` is compiled TypeScript; `npm ci` at the repository root builds it. The command only reads the
repository; the only file it writes is the one named by `--out` of `report` (and `baseline.json` next to it), and the
path must lie below the work tree.

## 3. Commands

```sh
aidlc-metrics intent <intent-id> [--ref <revision>] [--json]
aidlc-metrics range <from>..<to> [--json]
aidlc-metrics report --intent <intent-id> [--intent <intent-id> ...] --out <path> [--ref <revision>] [--json]
```

| Command | Effect |
|---------|--------|
| `intent <intent-id>` | Computes the metrics of one intent from the history reachable from `--ref` (default `HEAD`); the commits are attributed to the intent by their subjects (merge and record commits are classified by subject) |
| `range <from>..<to>` | Computes the commit metrics of a range of history and attributes the commits to intents |
| `report --intent <id> ...` | Computes the metrics of the listed intents, in the order given, and writes the aggregate (minimum, median and maximum of every numeric metric over the intents where it is `ok`) and the proposed targets to `--out` (`baseline.md`) and next to it (`baseline.json`) |

Options of `report`: `--intent` is required and repeatable, `--out` is required, `--ref` selects the revision. Every
command accepts `--json` (the bare result object on stdout, nothing on stdout when the run fails) and
`--log-level <level>`.

Exit codes: `0` success; `1` internal error; `2` invalid arguments (missing argument, unknown option, a range that is not `<from>..<to>`, an `--out` path outside the
work tree); `3` refused: an intent or a revision that the repository does not hold.

## 4. Metrics

Each metric has a name, a value, a unit, a source, a status and, when the status is `unavailable`, a reason.

| Metric | Unit | Source | Meaning |
|--------|------|--------|---------|
| `git.merge_commits` | count | git log | Merge commits of the intent |
| `git.merge_commits.integrate` | count | git log | Of them, merges of bolt branches by `aidlc-git integrate` |
| `git.merge_commits.sync` | count | git log | Of them, merges of the target branch into the topic branch |
| `git.merge_commits.pr` | count | git log | Of them, merges of the topic branch through a MR/PR |
| `git.merge_commits.other` | count | git log | Of them, all other merges |
| `git.record_commits` | count | git log | Commits that only record state |
| `git.record_commits_per_integration` | ratio | git log | Record commits per integration merge |
| `git.merge_commits_per_bolt` | ratio | git log | Merge commits per bolt |
| `git.branches` | count | git blocks of the bolts | Branches the intent used |
| `git.branch_name_max_length` | chars | git blocks of the bolts | Longest branch name |
| `git.worktrees` | count | git events | Worktrees the intent created |
| `exec.bolts` | count | bolt front matter | Completed bolts with a usable start and end time |
| `exec.max_concurrent_bolts` | count | bolt front matter | Largest number of bolts that overlapped in time |
| `exec.waves` | count | bolt front matter | Groups of bolts that overlapped |
| `exec.waves_detail` | list | bolt front matter | Per wave: bolts, wall time, summed time, speedup |
| `exec.parallel_speedup` | ratio | bolt front matter | Summed bolt time divided by wall time |
| `exec.excluded_bolts` | list | bolt front matter | Bolts left out with the reason (not complete, no time, zero duration) |
| `exec.runs_by_executor` | count | run records | Runs per executor kind |
| `exec.runs_skipped_lines` | count | run records | Unreadable run record lines |
| `questions.count_by_kind` | count | event log | Questions per decision kind |
| `questions.pending` | count | event log | Questions without an answer |
| `questions.latency_shown_s` | s | event log | Time from the first display to the answer (median and maximum) |
| `questions.latency_answered_s` | s | event log | Time from the question to the answer (median and maximum) |
| `questions.worker_idle_s` | s | event log | Time a worker waited for an answer |
| `questions.skipped_lines` | count | event log | Unreadable event log lines |
| `decisions.human_by_level` | count | event log | Decisions taken by the developer, per autonomy level |
| `decisions.coordinator_by_level` | count | event log | Decisions taken by the coordinator, per autonomy level |

A metric is `ok` with a value, or `unavailable` with a reason and no value, for example `no answered questions` for a
latency or `event log ... not found`. An unavailable metric is never replaced by zero, and the baseline report lists
the unavailable metrics in their own table.

## 5. Baseline report

`report` computes the metrics of each listed intent at one revision, aggregates them and lists the targets proposed for
the rows of the requirement "Process". The baseline of an intent is stored in `memory-bank/intents/<intent-id>/metrics/`:

- `baseline.md`: the metric table per intent, the aggregate, the table "Unavailable metrics" and the table "Proposed
  targets";
- `baseline.json`: the same data in the schema `aidlc-metrics/v1`, deterministic for the same history;
- `targets.yaml`: the targets approved for the intent, each with a metric, an operator, a value and a unit.

Example:

```sh
aidlc-metrics intent parallelisation-44ef99e2
aidlc-metrics range <from>..<to> --json
aidlc-metrics report --intent git-workflow-87d7fac1 --intent parallelisation-44ef99e2 \
  --out memory-bank/intents/parallelisation-44ef99e2/metrics/baseline.md
```

## 6. Operational notes

- The result depends only on the history reachable from the revision, so the same revision gives the same text.
- Bolts that are not complete are excluded from the execution metrics and listed in `exec.excluded_bolts`.
- Questions and decisions exist only for runs made with the question commands of `aidlc-run`; older intents report the
  question metrics as `unavailable`.

## 7. Troubleshooting

| Symptom | Cause | Action |
|---------|-------|--------|
| Exit `3`, `intent ... not found` | The intent directory does not exist at the revision | Check the id and `--ref` |
| Exit `3`, revision not found | `--ref` or the range does not resolve to a commit | Check the revision |
| Exit `2`, path outside the work tree | `--out` points outside the repository | Use a path below the work tree |
| Metric `unavailable` | The source file is missing or has no usable data | Read the reason column |

## 8. Related documents

- [Parallel bolt execution](../execution/guide.md)
- [Human interface](../execution/human-interface.md)
- [Git workflow](../git/workflow.md)
