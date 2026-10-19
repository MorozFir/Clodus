# Baseline report

- Schema: `aidlc-metrics-report/v1`
- Generated: 2026-10-19T19:15:11.849Z
- Command: `aidlc-metrics report --intent gate-round-budget-0d16ae8f --intent gate-stability-scope-e4146226 --intent git-workflow-followups-ba4ddd98 --intent model-selection --intent researcher-agent --out memory-bank/intents/parallelisation-44ef99e2/metrics/baseline.md`
- Aggregate: min / median / max over the intents where the metric is available; a latency summary contributes its p50

## Metrics

| Metric | gate-round-budget-0d16ae8f | gate-stability-scope-e4146226 | git-workflow-followups-ba4ddd98 | model-selection | researcher-agent | Aggregate |
| --- | --- | --- | --- | --- | --- | --- |
| `git.merge_commits` | 7 | 4 | 9 | 21 | 28 | 4 / 9 / 28 |
| `git.merge_commits.integrate` | 3 | 3 | 7 | 11 | 19 | 3 / 7 / 19 |
| `git.merge_commits.sync` | 3 | 0 | 1 | 8 | 5 | 0 / 3 / 8 |
| `git.merge_commits.pr` | 1 | 1 | 1 | 1 | 1 | 1 / 1 / 1 |
| `git.merge_commits.other` | 0 | 0 | 0 | 1 | 3 | 0 / 0 / 3 |
| `git.record_commits` | 3 | 3 | 7 | 0 | 0 | 0 / 3 / 7 |
| `git.record_commits_per_integration` | 1 | 1 | 1 | 0 | 0 | 0 / 1 / 1 |
| `git.merge_commits_per_bolt` | 3.5 | 2 | 1.5 | 2.1 | 1.6471 | 1.5 / 2 / 3.5 |
| `git.branches` | 4 | 4 | 8 | 11 | 18 | 4 / 8 / 18 |
| `git.branch_name_max_length` | 82 | 97 | 114 | 85 | 95 | 82 / 95 / 114 |
| `git.worktrees` | 4 | 4 | 8 | n/a | n/a | 4 / 4 / 8 |
| `exec.bolts` | 2 | 2 | 4 | 10 | 15 | 2 / 4 / 15 |
| `exec.max_concurrent_bolts` | 1 | 1 | 3 | 3 | 5 | 1 / 3 / 5 |
| `exec.waves` | 2 | 2 | 2 | 5 | 4 | 2 / 2 / 5 |
| `exec.waves_detail` | [{"bolts":["round-budget-gate-0d16ae8f"],"wall_s":271512,"sum_s":271512,"speedup":1},{"bolts":["round-budget-docs-0d16ae8f"],"wall_s":3065,"sum_s":3065,"speedup":1}] | [{"bolts":["stability-scope-bolt-tests-e4146226"],"wall_s":1959,"sum_s":1959,"speedup":1},{"bolts":["stability-scope-docs-e4146226"],"wall_s":4,"sum_s":4,"speedup":1}] | [{"bolts":["bash-guard-hardening-parsing-ba4ddd98","gate-report-history-attempts-ba4ddd98","orca-live-check-smoke-ba4ddd98"],"wall_s":22314,"sum_s":41245,"speedup":0.541},{"bolts":["bash-guard-hardening-ambiguous-parens-ba4ddd98"],"wall_s":7898,"sum_s":7898,"speedup":1}] | [{"bolts":["model-config-schema"],"wall_s":441995,"sum_s":441995,"speedup":1},{"bolts":["model-config-local-precommit","model-config-catalog"],"wall_s":3782,"sum_s":5194,"speedup":0.7281},{"bolts":["model-resolution-core"],"wall_s":5062,"sum_s":5062,"speedup":1},{"bolts":["model-resolution-cli"],"wall_s":4354,"sum_s":4354,"speedup":1},{"bolts":["model-delegation-executors","model-resolution-discovery","model-delegation-run-records","model-selection-docs-guide","model-delegation-aidlc-wiring"],"wall_s":104380,"sum_s":131407,"speedup":0.7943}] | [{"bolts":["search-benchmark-harness","clodus-skeleton-foundation","clodus-skeleton-vendor-relocation"],"wall_s":30064,"sum_s":37045,"speedup":0.8116},{"bolts":["research-gateway-routing","search-benchmark-decision","research-report-contract","research-gateway-guard","research-gateway-fetch-charset","research-gateway-rate-limits","research-gateway-self-hosted-backends","research-gateway-keyless-providers","research-gateway-guard-leak-hardening"],"wall_s":533544,"sum_s":1638781,"speedup":0.3256},{"bolts":["researcher-agent-integration","research-gateway-observer-wiring"],"wall_s":3253,"sum_s":4072,"speedup":0.7989},{"bolts":["researcher-docs-guide"],"wall_s":362,"sum_s":362,"speedup":1}] | - |
| `exec.parallel_speedup` | n/a | n/a | 0.541 | 0.7918 | 0.3374 | 0.3374 / 0.541 / 0.7918 |
| `exec.excluded_bolts` | [] | [] | [{"bolt":"bash-guard-hardening-arith-substitution-ba4ddd98","reason":"completed before started"},{"bolt":"orca-live-check-launcher-ba4ddd98","reason":"completed before started"}] | [] | [{"bolt":"research-installer-setup","reason":"completed before started"},{"bolt":"researcher-agent-definition","reason":"completed before started"}] | - |
| `exec.runs_by_executor` | n/a | n/a | n/a | {"orca":0,"subagent":25,"session":0} | n/a | - |
| `exec.runs_skipped_lines` | n/a | n/a | n/a | 0 | n/a | 0 / 0 / 0 |
| `questions.count_by_kind` | n/a | n/a | n/a | n/a | n/a | n/a |
| `questions.pending` | n/a | n/a | n/a | n/a | n/a | n/a |
| `questions.latency_shown_s` | n/a | n/a | n/a | n/a | n/a | n/a |
| `questions.latency_answered_s` | n/a | n/a | n/a | n/a | n/a | n/a |
| `questions.worker_idle_s` | n/a | n/a | n/a | n/a | n/a | n/a |
| `questions.skipped_lines` | n/a | n/a | n/a | n/a | n/a | n/a |
| `decisions.human_by_level` | n/a | n/a | n/a | n/a | n/a | n/a |
| `decisions.coordinator_by_level` | n/a | n/a | n/a | n/a | n/a | n/a |

## Unavailable metrics

- gate-round-budget-0d16ae8f: exec.parallel_speedup - no wave with at least 2 bolts
- gate-round-budget-0d16ae8f: exec.runs_by_executor - no run records
- gate-round-budget-0d16ae8f: exec.runs_skipped_lines - no run records
- gate-round-budget-0d16ae8f: questions.count_by_kind - event log memory-bank/intents/gate-round-budget-0d16ae8f/events.jsonl not found
- gate-round-budget-0d16ae8f: questions.pending - event log memory-bank/intents/gate-round-budget-0d16ae8f/events.jsonl not found
- gate-round-budget-0d16ae8f: questions.latency_shown_s - event log memory-bank/intents/gate-round-budget-0d16ae8f/events.jsonl not found
- gate-round-budget-0d16ae8f: questions.latency_answered_s - event log memory-bank/intents/gate-round-budget-0d16ae8f/events.jsonl not found
- gate-round-budget-0d16ae8f: questions.worker_idle_s - event log memory-bank/intents/gate-round-budget-0d16ae8f/events.jsonl not found
- gate-round-budget-0d16ae8f: questions.skipped_lines - event log memory-bank/intents/gate-round-budget-0d16ae8f/events.jsonl not found
- gate-round-budget-0d16ae8f: decisions.human_by_level - event log memory-bank/intents/gate-round-budget-0d16ae8f/events.jsonl not found
- gate-round-budget-0d16ae8f: decisions.coordinator_by_level - event log memory-bank/intents/gate-round-budget-0d16ae8f/events.jsonl not found
- gate-stability-scope-e4146226: exec.parallel_speedup - no wave with at least 2 bolts
- gate-stability-scope-e4146226: exec.runs_by_executor - no run records
- gate-stability-scope-e4146226: exec.runs_skipped_lines - no run records
- gate-stability-scope-e4146226: questions.count_by_kind - event log memory-bank/intents/gate-stability-scope-e4146226/events.jsonl not found
- gate-stability-scope-e4146226: questions.pending - event log memory-bank/intents/gate-stability-scope-e4146226/events.jsonl not found
- gate-stability-scope-e4146226: questions.latency_shown_s - event log memory-bank/intents/gate-stability-scope-e4146226/events.jsonl not found
- gate-stability-scope-e4146226: questions.latency_answered_s - event log memory-bank/intents/gate-stability-scope-e4146226/events.jsonl not found
- gate-stability-scope-e4146226: questions.worker_idle_s - event log memory-bank/intents/gate-stability-scope-e4146226/events.jsonl not found
- gate-stability-scope-e4146226: questions.skipped_lines - event log memory-bank/intents/gate-stability-scope-e4146226/events.jsonl not found
- gate-stability-scope-e4146226: decisions.human_by_level - event log memory-bank/intents/gate-stability-scope-e4146226/events.jsonl not found
- gate-stability-scope-e4146226: decisions.coordinator_by_level - event log memory-bank/intents/gate-stability-scope-e4146226/events.jsonl not found
- git-workflow-followups-ba4ddd98: exec.runs_by_executor - no run records
- git-workflow-followups-ba4ddd98: exec.runs_skipped_lines - no run records
- git-workflow-followups-ba4ddd98: questions.count_by_kind - event log memory-bank/intents/git-workflow-followups-ba4ddd98/events.jsonl not found
- git-workflow-followups-ba4ddd98: questions.pending - event log memory-bank/intents/git-workflow-followups-ba4ddd98/events.jsonl not found
- git-workflow-followups-ba4ddd98: questions.latency_shown_s - event log memory-bank/intents/git-workflow-followups-ba4ddd98/events.jsonl not found
- git-workflow-followups-ba4ddd98: questions.latency_answered_s - event log memory-bank/intents/git-workflow-followups-ba4ddd98/events.jsonl not found
- git-workflow-followups-ba4ddd98: questions.worker_idle_s - event log memory-bank/intents/git-workflow-followups-ba4ddd98/events.jsonl not found
- git-workflow-followups-ba4ddd98: questions.skipped_lines - event log memory-bank/intents/git-workflow-followups-ba4ddd98/events.jsonl not found
- git-workflow-followups-ba4ddd98: decisions.human_by_level - event log memory-bank/intents/git-workflow-followups-ba4ddd98/events.jsonl not found
- git-workflow-followups-ba4ddd98: decisions.coordinator_by_level - event log memory-bank/intents/git-workflow-followups-ba4ddd98/events.jsonl not found
- model-selection: git.worktrees - no git: block in memory-bank/intents/model-selection/requirements.md and no git events table below memory-bank/intents/model-selection/
- model-selection: questions.count_by_kind - event log memory-bank/intents/model-selection/events.jsonl not found
- model-selection: questions.pending - event log memory-bank/intents/model-selection/events.jsonl not found
- model-selection: questions.latency_shown_s - event log memory-bank/intents/model-selection/events.jsonl not found
- model-selection: questions.latency_answered_s - event log memory-bank/intents/model-selection/events.jsonl not found
- model-selection: questions.worker_idle_s - event log memory-bank/intents/model-selection/events.jsonl not found
- model-selection: questions.skipped_lines - event log memory-bank/intents/model-selection/events.jsonl not found
- model-selection: decisions.human_by_level - event log memory-bank/intents/model-selection/events.jsonl not found
- model-selection: decisions.coordinator_by_level - event log memory-bank/intents/model-selection/events.jsonl not found
- researcher-agent: git.worktrees - no git: block in memory-bank/intents/researcher-agent/requirements.md and no git events table below memory-bank/intents/researcher-agent/
- researcher-agent: exec.runs_by_executor - no run records
- researcher-agent: exec.runs_skipped_lines - no run records
- researcher-agent: questions.count_by_kind - event log memory-bank/intents/researcher-agent/events.jsonl not found
- researcher-agent: questions.pending - event log memory-bank/intents/researcher-agent/events.jsonl not found
- researcher-agent: questions.latency_shown_s - event log memory-bank/intents/researcher-agent/events.jsonl not found
- researcher-agent: questions.latency_answered_s - event log memory-bank/intents/researcher-agent/events.jsonl not found
- researcher-agent: questions.worker_idle_s - event log memory-bank/intents/researcher-agent/events.jsonl not found
- researcher-agent: questions.skipped_lines - event log memory-bank/intents/researcher-agent/events.jsonl not found
- researcher-agent: decisions.human_by_level - event log memory-bank/intents/researcher-agent/events.jsonl not found
- researcher-agent: decisions.coordinator_by_level - event log memory-bank/intents/researcher-agent/events.jsonl not found

## Proposed targets

| Requirement | Baseline aggregate | Proposed target | Source metric |
| --- | --- | --- | --- |
| Branches per intent | 4 / 8 / 18 (count, n=5) | 1 host branch + concurrent bolt branches only | `git.branches` |
| Merge overhead (merge commits per isolated bolt) | 1.5 / 2 / 3.5 (ratio, n=5) | = 1 | `git.merge_commits_per_bolt` |
| Record commits (per integration besides the merge) | 0 / 1 / 1 (ratio, n=5) | = 0 | `git.record_commits_per_integration` |
| Branch name length (max characters) | 82 / 95 / 114 (chars, n=5) | < 60 | `git.branch_name_max_length` |
| Parallel speedup (wave wall time / sum of bolt times) | 0.3374 / 0.541 / 0.7918 (ratio, n=3) | < 1 for waves of >= 2 bolts | `exec.parallel_speedup` |
| Question latency (asked -> shown in coordinator terminal) | n/a | no baseline | `questions.latency_shown_s` |
