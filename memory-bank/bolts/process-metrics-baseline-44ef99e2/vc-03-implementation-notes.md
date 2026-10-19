---
stage: implement
bolt: process-metrics-baseline-44ef99e2
created: 2026-10-19T22:20:00Z
---

# Implementation Notes - process-metrics

## Summary

The `aidlc-metrics` command line is implemented with the commands `intent`, `range` and `report`. Git metrics come from
the commit subjects and the `git:` blocks, git events tables and bolt frontmatter of `memory-bank`; execution metrics
come from bolt `started`/`completed` times and run record files; question metrics come from `events.jsonl`. The baseline
of the five requested intents is generated into `memory-bank/intents/parallelisation-44ef99e2/metrics/`. All 91 tests of
the metrics files and of the launcher block pass with `vitest --maxWorkers=2`; the build, eslint and prettier are clean.

## Files Changed

- [x] `integrations/specsmd/src/metrics/cli/main.ts` - command specification of `aidlc-metrics`, `runMetricsCli`; strips `--json` before the shared command framework so that stdout holds the bare result object and stays empty on a failure; validates the `report` options (duplicates, `.md` suffix, `--out` inside the work tree after link resolution) and writes `baseline.md` and `baseline.json` atomically.
- [x] `integrations/specsmd/src/metrics/cli/render.ts` - plain table (name, value, unit, status, reason) of a metric set and of the intents attributed in a range.
- [x] `integrations/specsmd/src/metrics/intent-metrics.ts` - builds the metric set of an intent and of a range; refuses a missing intent directory and an unresolved revision with exit 3.
- [x] `integrations/specsmd/src/metrics/git-history.ts` - read-only git calls (argument arrays, fixed environment): work tree root, commit resolution, commit list with parent count and subject.
- [x] `integrations/specsmd/src/metrics/git-metrics.ts` - classifies merge commits (integrate, sync, pr, other) and record commits by subject, attributes them to intents, and derives branch, branch name length and worktree metrics.
- [x] `integrations/specsmd/src/metrics/intent-data.ts` - reads intent `git:` blocks, bolt frontmatter and the git events tables below an intent directory.
- [x] `integrations/specsmd/src/metrics/exec-metrics.ts` - bolt, wave, speedup and exclusion metrics; run record counts per executor.
- [x] `integrations/specsmd/src/metrics/exec/waves.ts` - waves as overlap components, maximum concurrency, parallel speedup.
- [x] `integrations/specsmd/src/metrics/question-metrics.ts` - question counts, pending, latencies, worker idle time and decision counts, or the unavailable records naming the missing log.
- [x] `integrations/specsmd/src/metrics/questions/events.ts` - line-by-line reader of the event log that never throws.
- [x] `integrations/specsmd/src/metrics/report/baseline.ts` - aggregate (min, median, max), proposed targets, JSON and markdown renderings.
- [x] `integrations/specsmd/src/metrics/metric.ts` - constructors of ok and unavailable metric records and the rounding of ratios.
- [x] `integrations/specsmd/src/metrics/errors.ts` - refusal error with exit code 3.
- [x] `integrations/specsmd/bin/aidlc-metrics` - launcher, same contract as `bin/aidlc-models` (mode 0755, exit 5 with the install hint when `dist` is missing).
- [x] `integrations/specsmd/package.json` - bin entry `aidlc-metrics`.
- [x] `memory-bank/intents/parallelisation-44ef99e2/metrics/baseline.md` and `baseline.json` - generated baseline.
- [x] `memory-bank/bolts/process-metrics-baseline-44ef99e2/vc-03-implementation-notes.md` - this document.

`src/bin/aidlc-metrics.ts` and `src/metrics/types.ts` are unchanged (the stub already had the final wiring and types).

## Decisions

- **Bare JSON output**: `--json` prints the metric set itself, as required by the story, not the shared result envelope; the flag is removed from the argument list before the shared framework runs, as `aidlc-models resolve` does.
- **Attribution of merges**: a merge commit (two or more parents) with a `merge(<intent>): ...` subject belongs to that intent; a pull request subject or a `Merge branch 'a' into b` subject belongs to the intent that owns the branch. A branch is owned by the first intent (id order) that names it in a `git:` block, bolt field or branch-created row, as the topic prefix of a bolt work branch, or in its own scoped merge subjects. Record commits belong to the intent of the named bolt, or to the scope intent for a stage.
- **Verbs of scoped merges**: `integrate bolt|stage|inception` is integrate; `integrate dev`, `integrate <branch> with`, `integrate topic [branch] into|with` and `merge <a> into <b>` are sync; anything else is other. `integrate topic branch with ...` was added after the baseline run showed it falling into other.
- **Branches**: distinct names from the `git:` block, bolt `work_branch` and `git.branch`, branch-created rows, pull request branches and branches named by scoped merge subjects (the base branches dev, main and master are excluded). Worktrees are distinct paths from the `git:` block, bolt `git.worktree` and all git events rows; the metric is unavailable when an intent has neither a `git:` block nor a git events table.
- **Measured bolts**: `exec.bolts` counts the bolts that entered the waves; excluded bolts are listed with the reason in `exec.excluded_bolts`. A zero-length interval is excluded as well.
- **Aggregate of latencies**: a latency summary contributes its p50 to the aggregate; metrics with object or list values have no aggregate entry. Even-sized samples use the mean of the two middle values (four decimals).
- **Proposed targets**: one row per NFR "Process" row of `requirements.md` with the target text of that table; a row without any baseline is marked `no baseline`. Final targets are decided at the checkpoint.
- **`--out` containment**: the existing part of the path is resolved through symbolic links before it is compared with the work tree root.

## Deviations

- `package.json`: the new bin line required adding a comma to the preceding line, so two lines differ in the diff.
- `report` accepts an optional `--ref` (the same option as `intent`) so that a baseline can be reproduced from a fixed revision; it is recorded in the command line of the report header. The plan lists `--ref` for the CLI in general.
- `targets.yaml` (`baseline-report#AC-8`, manual criterion) is not written here: it follows the checkpoint decision on the proposed targets.

## Conflicts Raised

None.

## Green Gate

- Last green report: not produced in this attempt (gate commands are run by the orchestrator)
- Attempts in this round: 1

## Dependencies Added

None.

## Developer Notes

- Baseline values of `gate-round-budget-0d16ae8f` match the recorded ones: merge commits 7 (integrate 3, sync 3, pr 1), record commits 3, branches 4, worktrees 4.
- Several historic bolts of `git-workflow-followups-ba4ddd98` and `researcher-agent` have `completed` earlier than `started` in frontmatter; they are excluded and listed in `exec.excluded_bolts`, so the speedup baseline rests on three intents.
- Question metrics are unavailable for all five intents (no `events.jsonl`), so the question latency target is `no baseline`.
- `baseline.md` records the wall-clock time of the run in its header; the content except `generated_at` is deterministic for a given history and `--ref`.

## Fix round 1

- `integrations/specsmd/src/metrics/git-history.ts` (`readLog`): before reading the log it runs `git rev-parse --is-shallow-repository`; when the answer is `true` it raises the refusal error (exit 3) that names the history of the revision and states the repository is a shallow clone. Nothing is written to stdout.
- `integrations/specsmd/src/metrics/git-metrics.ts` (`branchesOfScopedMerge`): the word after `integrate` in `integrate <x> with` subjects is no longer added to the branch names. `mergeKindOf` is unchanged, so such subjects are still counted as sync merges.
- `integrations/specsmd/src/metrics/intent-data.ts` (`readAllBolts`): the bolt id from frontmatter is used only when it is a single safe path segment (starts with a letter or digit, contains only letters, digits, dot, underscore, hyphen, no `..`); otherwise the directory name under `memory-bank/bolts` is used. `exec-metrics.ts` is unchanged and builds run record paths from the sanitized id.
- Baseline regenerated with the command recorded in the header of `baseline.md`. Only `generated_at` changed; all metric values are unchanged. Reference values of `gate-round-budget-0d16ae8f` hold: merge commits 7 (integrate 3, sync 3, pr 1), record commits 3, branches 4, worktrees 4.
- Dependencies added: none. Gate commands not run in this attempt.
