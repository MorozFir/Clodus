# Comparison report: parallelisation-44ef99e2

- Schema: `aidlc-metrics-report/v1`
- Generated: 2026-10-29T13:51:46.953Z
- Command: `aidlc-metrics report --intent parallelisation-44ef99e2 --baseline memory-bank/intents/parallelisation-44ef99e2/metrics/baseline.json --targets memory-bank/intents/parallelisation-44ef99e2/metrics/targets.yaml --notes memory-bank/intents/parallelisation-44ef99e2/metrics/final-notes.md --out memory-bank/intents/parallelisation-44ef99e2/metrics/final.md`
- Baseline: median of the baseline aggregate, with min / max in brackets; Delta = Result - Baseline median

## Metrics

| Metric | Baseline | Result | Delta | Target | Verdict |
| --- | --- | --- | --- | --- | --- |
| `git.merge_commits` | 9 (4 / 28) | 15 | 6 | - | no-target |
| `git.merge_commits.integrate` | 7 (3 / 19) | 15 | 8 | - | no-target |
| `git.merge_commits.sync` | 3 (0 / 8) | 0 | -3 | - | no-target |
| `git.merge_commits.pr` | 1 (1 / 1) | 0 | -1 | - | no-target |
| `git.merge_commits.other` | 0 (0 / 3) | 0 | 0 | - | no-target |
| `git.record_commits` | 3 (0 / 7) | 4 | 1 | - | no-target |
| `git.record_commits_per_integration` | 1 (0 / 1) | 0.2667 | -0.7333 | = 0 ratio | not-met |
| `git.merge_commits_per_bolt` | 2 (1.5 / 3.5) | 0.9375 | -1.0625 | = 1 ratio | not-met |
| `git.branches` | 8 (4 / 18) | 17 | 9 | = 1 host branch (plus concurrent bolt branches only) | not-met |
| `git.branch_name_max_length` | 95 (82 / 114) | 89 | -6 | < 60 chars | not-met |
| `git.worktrees` | 4 (4 / 8) | 17 | 13 | - | no-target |
| `exec.bolts` | 4 (2 / 15) | 15 | 11 | - | no-target |
| `exec.max_concurrent_bolts` | 3 (1 / 5) | 6 | 3 | - | no-target |
| `exec.waves` | 2 (2 / 5) | 4 | 2 | - | no-target |
| `exec.parallel_speedup` | 0.541 (0.3374 / 0.7918) | 0.4572 | -0.0838 | < 1 ratio (waves of at least 2 bolts) | met |
| `exec.runs_skipped_lines` | 0 (0 / 0) | 0 | 0 | - | no-target |
| `questions.pending` | n/a | 0 | n/a | - | no-target |
| `questions.latency_shown_s` | n/a | n/a | n/a | < 60 s (asked -> shown while the coordinator is active; no baseline) | unavailable |
| `questions.latency_answered_s` | n/a | n/a | n/a | - | unavailable |
| `questions.worker_idle_s` | n/a | 0 | n/a | - | no-target |
| `questions.skipped_lines` | n/a | 0 | n/a | - | no-target |

1/6 targets met

## Unavailable metrics

- questions.latency_shown_s - no answered questions
- questions.latency_answered_s - no answered questions

## Other metrics

- `exec.runs_by_executor`: {"orca":1,"subagent":365,"session":5}
- `questions.count_by_kind`: {}
- `decisions.human_by_level`: {"supervised":0,"assisted":0,"autonomous":119}
- `decisions.coordinator_by_level`: {"supervised":0,"assisted":0,"autonomous":62}

## Notes

- Bolt process-metrics-report-44ef99e2 is excluded from the waves: status is in-progress, not complete
- Transition: construction of this intent ran partly on the old tooling. Four bolts (bolt-execution-spike, git-model-branches, human-interface-autonomy, process-metrics-baseline) ran on long branch names `feature/parallelisation--construction--<unit>--<intent>` (83 to 89 characters); the other twelve bolts ran on `bolt/<bolt-id>` (33 to 40 characters).
- Record commits: the 4 `record integration of bolt` commits (bolt-execution-spike, git-model-branches, process-metrics-baseline, git-model-integration) belong to integrations made before the single-merge integration was in use; the 11 later integrations have a single merge commit with the `Bolt:` trailer and no record commit.
- `git.branches` counts every branch name the intent ever used (topic branch, 4 long work branches, 12 bolt branches), not the branches that exist at the same time; at most 6 bolt branches were concurrent (`exec.max_concurrent_bolts`).
- `git.merge_commits_per_bolt` divides the 15 integration merges by 16 bolts: this report is produced on the last bolt (`process-metrics-report-44ef99e2`) before its own integration; after that merge the ratio is 16/16 = 1.
- Question metrics: `events.jsonl` of the intent holds decision records only; the coordinator did not record question events, so `questions.latency_shown_s` has no data. `questions.count_by_kind` and `decisions.*_by_level` are measured from the log.
- Git block schema `aidlc-git-state/v2` has no `inception_branch` and `operations_branch`; integrations are counted from the merge subject `merge(<intent>): integrate bolt <id>` or the `Bolt:` trailer.
- New-model subset: the 11 integrations after the switch to `bolt/<bolt-id>` and single merges have 0 record commits, branch names of 33 to 40 characters (below the target of 60) and 1 merge commit per isolated bolt (target = 1); the cumulative verdicts above include the pre-switch bolts.
