---
id: execution-question-metrics
unit: process-metrics
intent: parallelisation-44ef99e2
status: complete
priority: must
created: 2026-10-19T18:15:00.000Z
assigned_bolt: process-metrics-baseline-44ef99e2
implemented: true
---

# Story: execution-question-metrics

## User Story

**As a** developer measuring the AI-DLC process
**I want** `aidlc-metrics` to compute execution metrics (concurrent bolts, wave wall time against the sum of bolt
times, executors) and question metrics (count by kind, latency, worker idle time, human interactions per autonomy
level) of an intent
**So that** the parallel speedup and the cost of questions to the human are measured, and missing data is reported
instead of guessed

## Acceptance Criteria

- [ ] **Given** a fixture intent with three bolts whose `bolt.md` frontmatter has `started`/`completed`
  A: 10:00-12:00, B: 11:00-13:00, C: 14:00-15:00 (same day, UTC), **When** `aidlc-metrics intent <id> --json` runs,
  **Then** `exec.bolts` = 3, `exec.max_concurrent_bolts` = 2, `exec.waves` = 2, and `exec.waves_detail` lists the wave
  `[A, B]` with `wall_s` = 10800, `sum_s` = 14400, `speedup` = 0.75 and the wave `[C]` with `wall_s` = 3600,
  `sum_s` = 3600, `speedup` = 1
- [ ] **Given** the same fixture, **When** the command runs, **Then** `exec.parallel_speedup` equals the ratio
  sum(`wall_s`) / sum(`sum_s`) over waves of at least 2 bolts (0.75 here) with `unit: "ratio"`; with no wave of at
  least 2 bolts it has `status: "unavailable"` and `reason` `no wave with at least 2 bolts`
- [ ] **Given** a bolt of the intent with `started` or `completed` missing or `status` other than `complete`, **When**
  the command runs, **Then** that bolt is excluded from waves, listed in `exec.excluded_bolts` with the missing field,
  and the other bolts are still measured
- [ ] **Given** run records in `memory-bank/bolts/<bolt>/model-runs.jsonl` and
  `memory-bank/intents/<intent>/model-runs.jsonl` (schema of `integrations/specsmd/src/models/runs/types.ts`), **When**
  the command runs, **Then** `exec.runs_by_executor` has `status: "ok"` and the counts per `executor`
  (`orca`, `subagent`, `session`) of the records of the intent's bolts; with no run record file it is `unavailable`
  with `reason` `no run records`; a malformed line is skipped and counted in `exec.runs_skipped_lines`
- [ ] **Given** a fixture intent without `memory-bank/intents/<intent>/events.jsonl`, **When** the command runs,
  **Then** every question metric (`questions.count_by_kind`, `questions.latency_shown_s`,
  `questions.latency_answered_s`, `questions.worker_idle_s`, `decisions.human_by_level`) has
  `status: "unavailable"` and `reason` `event log memory-bank/intents/<intent>/events.jsonl not found`, and the exit
  code is 0
- [ ] **Given** an `events.jsonl` with question events of kinds `checkpoint` (2) and `procedural` (1) carrying
  `asked_at`, `shown_at`, `answered_at` 30 s and 90 s apart in a fixed fixture, **When** the command runs, **Then**
  `questions.count_by_kind` = `{"checkpoint": 2, "procedural": 1}`, `questions.latency_shown_s` and
  `questions.latency_answered_s` report `p50` and `max` in seconds, `questions.worker_idle_s` is the sum of
  `answered_at - asked_at`, and a question without `answered_at` is counted in `questions.pending` and excluded from
  latencies
- [ ] **Given** decision records in `events.jsonl` with `decided_by: human|coordinator` and `level:
  supervised|assisted|autonomous`, **When** the command runs, **Then** `decisions.human_by_level` counts the human
  decisions per level and `decisions.coordinator_by_level` the coordinator decisions per level
- [ ] **Given** `events.jsonl` with a line that is not valid JSON or a record whose type is unknown, **When** the
  command runs, **Then** the line is skipped, counted in `questions.skipped_lines`, and the command exits 0

## Technical Notes

- Bolt frontmatter: `started`, `completed`, `status`, `intent` in `memory-bank/bolts/<bolt>/bolt.md`; timestamps occur
  both as `2026-10-11T13:32:14.000Z` and as quoted `"2026-10-14T16:57:26Z"` and must parse the same.
- A wave is a connected component of bolts whose `[started, completed]` intervals overlap; `wall_s` = latest
  `completed` - earliest `started`; `sum_s` = sum of bolt durations. `max_concurrent_bolts` is the maximum number of
  overlapping intervals at one instant (sweep line). Historical intents ran mostly sequentially, so values near 1 or
  `unavailable` are expected in the baseline.
- Run records: `runsFileFor` in `integrations/specsmd/src/models/runs/log.ts:391`, `RunRecord` and `Executor` in
  `integrations/specsmd/src/models/runs/types.ts`; read with the existing parser where it accepts partial files,
  otherwise line by line. Today only `memory-bank/bolts/model-delegation-run-records/model-runs.jsonl` exists
  (25 records, all `executor: subagent`).
- Event log: path and record shapes are owned by unit `human-interface` (story `question-event-log`:
  `QuestionEvent` id, kind, bolt, stage, options, recommendation, asked_at, shown_at, answered_at; `DecisionRecord`
  kind, decided_by, level, rule, approver, time). The baseline bolt runs before that unit: the reader is written
  against the fields named in `units/human-interface/unit-brief.md` and adapted by bolt
  `process-metrics-report-44ef99e2` if the final schema differs. Metrics derived from it never fail the command.
- Event log fields may be named in snake_case; durations are computed in whole seconds.

## Dependencies

### Requires
- git-process-metrics (CLI skeleton, metric record, intent resolution)
- human-interface / question-event-log (event log format; only for real data, the fixture covers the reader)

### Enables
- baseline-report
- comparison-report

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| `completed` earlier than `started` | bolt excluded, listed in `exec.excluded_bolts` with `completed before started` |
| Two bolts touching exactly (A ends when B starts) | not overlapping: separate waves |
| Single bolt intent | `exec.max_concurrent_bolts` = 1, `exec.parallel_speedup` `unavailable` |
| Empty `events.jsonl` | question counts 0 with `status: "ok"`, latencies `unavailable` (`no answered questions`) |
| `shown_at` missing but `answered_at` present | counted in `latency_answered_s`, excluded from `latency_shown_s` |
| Run record of a bolt of another intent in an intent-level file | ignored |

## Out of Scope

- Defining the event log format (unit `human-interface`)
- Live monitoring or dashboards
- Token usage and cost metrics (already reported by `aidlc-models report`)
