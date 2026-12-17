---
stage: implement
bolt: process-metrics-questions-93c27685
created: 2026-11-03T08:00:00Z
---

# Implementation Notes - process-metrics

## Summary

The event log reader of `aidlc-metrics` now folds the question lines through `foldLog` of the question writer, so the
reader and the writer use one record schema and question latency is measurable from `aidlc-run ask`, `inbox` and
`answer` to `aidlc-metrics intent`. The accuracy defects are fixed in the readers under `integrations/specsmd/src/metrics`:
reader errors are refused with exit 3, times without an offset are UTC, a shallow clone is refused only when the range
reaches a shallow commit, `integrate <branch> with` names its branch, symbolic links are refused, durations are whole
seconds, bolts are addressed by directory name and worktree paths are compared resolved. All 10 metrics test files
(118 tests) pass with `npx vitest run src/metrics`.

## Files Changed

- [x] `integrations/specsmd/src/metrics/time.ts` - new; `parseInstant` reads a text or date as epoch milliseconds, a text without an offset as UTC.
- [x] `integrations/specsmd/src/metrics/questions/events.ts` - `readEventLog` classifies lines, passes writer lines (`question`, `shown`, `answered`, `delivery`, `notified`, `orca-message`, `orca-bind`) to `foldLog`, maps a missing kind to `unclassified`, counts malformed lines, unknown types and questions with unparseable or inverted times in `skipped_lines`; the repeated-answer warning of `foldLog` is not counted.
- [x] `integrations/specsmd/src/metrics/question-metrics.ts` - latencies use `parseInstant` and are rounded to whole seconds per question; worker idle time is the sum of the rounded values; the event log is read through the checked reader.
- [x] `integrations/specsmd/src/metrics/intent-data.ts` - checked reads: a symbolic link, an unreadable file or directory and unparseable bolt or requirements frontmatter are refused with `MetricsRefusalError` naming the relative path and the cause; the bolt id is the directory name; `readOptionalText` takes the work tree root.
- [x] `integrations/specsmd/src/metrics/exec-metrics.ts` - bolt times via `parseInstant`; run record files are read through the checked reader and addressed by bolt directory name.
- [x] `integrations/specsmd/src/metrics/intent-metrics.ts` - `assertIntentExists` refuses a stat error other than a missing entry, naming the path and the cause; passes the root to `layoutMetrics`.
- [x] `integrations/specsmd/src/metrics/git-history.ts` - `readLog` refuses a shallow clone only when `git rev-list` of the range contains a commit listed in the shallow file of the repository.
- [x] `integrations/specsmd/src/metrics/git-metrics.ts` - `integrate <branch> with` adds the branch (not the placeholder `topic`) to the mentioned branches; declared worktree paths are resolved against the work tree root before counting.

## Decisions

- **Questions with bad times are counted, not dropped silently**: the question is removed from the question list and counted once in `questions.skipped_lines` (plan decision 2); the check lives in `readEventLog`, so every consumer sees the same list.
- **Line classification before the fold**: unknown line types and non-JSON lines are counted by the reader; known writer types go to `foldLog`, whose warnings (malformed question, orphan line, invalid id, duplicate question) are counted. A repeated `answered` line is a legal writer output and is not counted.
- **Bolt id is the directory name**: the id in the bolt frontmatter is no longer used for addressing, so run records and waves follow the directory (plan decision 8).
- **Shallow check by reachability**: the shallow file is located with `git rev-parse --git-path shallow`; if it cannot be read the range is refused as undeterminable.
- **Worktree comparison**: `path.resolve` against the work tree root, without resolving links of the declared path; two spellings of one existing path count once.

## Deviations

None. Rounding applies to question latencies and worker idle time as in plan decision 8; wave durations are unchanged.

## Conflicts Raised

None.

## Findings settlement (`metrics-accuracy-fixes#AC-3`)

| Finding | Settlement | Test or rationale |
|---------|------------|-------------------|
| f-85351b7b6bff | fixed | `events.test.ts::readEventLog and the question writer > folds shown and answered lines of the writer into asked, shown and answered times`; `question-events-end-to-end.test.ts::question events end to end > ask, inbox and answer through aidlc-run give question latency in aidlc-metrics intent` |
| f-0156446c7508 | fixed | `metrics-accuracy.test.ts::metrics accuracy: reader errors are reported > counts a question with inverted times in questions.skipped_lines and leaves it out of the latencies` |
| f-00f18a5680dc | fixed | `metrics-accuracy.test.ts::metrics accuracy: reader errors are reported > refuses an intent whose directory cannot be inspected with exit 3 naming the path and the cause, not as missing` |
| f-09a23d053104 | fixed | `metrics-accuracy.test.ts::metrics accuracy: reader errors are reported > refuses a bolt document with unparseable frontmatter with exit 3 naming the file` |
| f-23bcb75a7b24 | fixed | `metrics-accuracy.test.ts::metrics accuracy: plain table > prints in the value column of the plain table exactly the JSON value of every metric, summaries and lists included` (test only; the table renderer was already correct) |
| f-27940cb705f4 | accepted | Zero-duration bolts have no wave to join; they are listed in `exec.excluded_bolts` with the reason `zero duration`, so the exclusion is visible in the report and is not a silent loss. |
| f-38597aae7e78 | fixed | `metrics-accuracy.test.ts::metrics accuracy: times without an offset are UTC > reads bolt started and completed without an offset as UTC` |
| f-6aa814cb55d1 | fixed | `metrics-accuracy.test.ts::metrics accuracy: shallow clone > measures a range of a shallow clone that does not reach a shallow commit and refuses one that does naming the shallow clone` |
| f-6cf6274b9123 | fixed | `metrics-accuracy.test.ts::metrics accuracy: merge subjects name their branch > counts the branch of integrate <branch> with as mentioned and not the placeholder topic` |
| f-78224eed6317 | accepted | The test that runs the built entry together with the launcher belongs to `src/shared/launchers.test.ts`, outside the owned paths of this unit; the metrics reader behaviour does not depend on it. |
| f-7933983ba3ca | accepted | `git.branches` counts the names that the intent documents declare plus the names its merge subjects mention; a merge subject names a branch that may no longer be declared, and it is part of the history of the intent. |
| f-81da41116a16 | fixed | `metrics-accuracy.test.ts::metrics accuracy: worktree spellings > counts a relative and an absolute spelling of one worktree once` |
| f-93ebe9161085 | accepted | No test with an even number of ok sets exists in `report.test.ts` or `comparison.test.ts` (the aggregate tests use 3 ok sets); the even branch of `medianOf` in `report/baseline.ts` averages the two middle values rounded to four decimals and was not changed. A repro test is outside this bolt because tests are locked; it needs a follow-up test or a human decision on the settlement. |
| f-998c545aa170 | accepted | Proposed targets ignoring the NFR target text are superseded by `metrics/targets.yaml` and the comparison report, which carry the targets. |
| f-aa5d534ab13b | fixed | `metrics-accuracy.test.ts::metrics accuracy: durations are whole seconds > reports latency and worker idle time in whole seconds rounded` |
| f-bc3f94193f0a | fixed | `metrics-accuracy.test.ts::metrics accuracy: bolts are addressed by their directory > reads run records and waves of a bolt by its directory name when the frontmatter id differs` |
| f-cab94e13b1f0 | accepted | A pull request merge is attributed to the intent that owns the branch (first declaring intent in id order); a branch declared by two intents cannot be split from the subject alone. |
| f-d398ce67bae4 | fixed | `metrics-accuracy.test.ts::metrics accuracy: symlinked inputs are refused > refuses a symlinked bolt document, event log and run record with exit 3 naming the path` |
| f-e447a073cf45 | fixed | Duplicate of f-6aa814cb55d1; same test. |
| f-f69adb3519e6 | fixed | Duplicate of f-6cf6274b9123; same test. |

## Green Gate

- Last green report: not yet run (the orchestrator runs the gate)
- Attempts in this round: 1

## Dependencies Added

None.

## Developer Notes

- `npm run typecheck` passes. `npm run lint` reports two `no-dynamic-delete` errors in the locked test file `metrics-accuracy.test.ts` (lines 465 and 584); no production file has a lint error.
- Frontmatter times of other intents are parsed as well: one unparseable bolt or requirements document of any intent refuses the whole run, naming the file.
