---
stage: test
bolt: process-metrics-questions-93c27685
created: 2026-11-03T07:20:00Z
---

# Test Plan - process-metrics

## Summary

Two new test files and two edited test files, 24 new or rewritten tests, 4 of them property tests. No stubs: every
module under test exists and each new test fails by assertion against the topic-branch code.

- `question-events-end-to-end.test.ts` drives the real writer commands (`ask`, `inbox`, `answer` through
  `runQuestionsCommand`) with fixed clocks in a temporary git repository, then runs `aidlc-metrics intent --json`
  in process.
- `questions/events.test.ts` gets a new describe block, `readEventLog and the question writer`, which checks the
  one-schema rule (decision 1) against `foldLog` of `src/run/questions/log.ts`, using writer lines from
  `src/run/questions/test-helpers.ts`. The generator of the existing property now produces ordered times, because
  inverted times are counted as skipped (decision 2).
- `metrics-accuracy.test.ts` holds one or more repro tests for each finding settled `fixed` in the triage table of
  `vc-01-plan.md`, organised by decision. Each test uses its own temporary repository, and the time-zone tests set
  `TZ=Asia/Tokyo` and restore it afterwards.
- `metrics/test-helpers.ts` `questionLine` now writes the writer shape: a `question` line with `asked_at`, then
  `shown` and `answered` lines with `at`. This replaces the inline `shown_at`/`answered_at` form that decision 1
  drops. Because of this, the existing tests of `exec-question-metrics.test.ts` (`aidlc-metrics question metrics`)
  and of `readEventLog` read writer-shaped logs and are red until decision 1 is implemented. Their assertions are
  unchanged.

## Tests

- `integrations/specsmd/src/metrics/questions/question-events-end-to-end.test.ts` - ask at +0 s, inbox at +30 s,
  answer at +90 s, plus a second question that is asked and shown but not answered; the report shows count by kind,
  pending 1, shown latency 30/30, answered latency 90/90, worker idle 90 and skipped lines 0
  (`question-events-end-to-end#AC-1`).
- `integrations/specsmd/src/metrics/questions/events.test.ts` - writer `shown`/`answered`/`delivery` lines fold into
  asked/shown/answered times; a question without a kind is `unclassified`; a property that every writer line shape
  gives the same times as `foldLog` with no skipped line; a property that t1 <= t2 <= t3 are read back exactly
  (`question-events-end-to-end#AC-2`, `metrics-accuracy-fixes#AC-2`). The existing tests now read writer-shaped
  lines through the edited `questionLine` helper.
- `integrations/specsmd/src/metrics/metrics-accuracy.test.ts` - reader errors are refused with exit 3: ELOOP on the
  intent directory, an `events.jsonl` that is a directory, unparseable bolt and requirements frontmatter. Questions
  with inverted or unparseable times are counted in `questions.skipped_lines`. Times without an offset are read as
  UTC (bolt and question). A shallow-clone range is measured when complete and refused when it reaches a shallow
  commit. `integrate <branch> with` names the branch but not `topic`. A symlinked bolt document, event log or run
  record (of a bolt or of the intent) is refused. Latency and worker idle time are rounded to whole seconds. Run
  records and waves address a bolt by its directory name. A relative and an absolute worktree spelling count once.
  The plain table value column equals the JSON value of every metric (`metrics-accuracy-fixes#AC-1`, `#AC-2`,
  `#AC-3`).
- `integrations/specsmd/src/metrics/exec-question-metrics.test.ts` - not edited. Its question tests now go through
  the writer-shaped `questionLine` helper.

## Stubs

None (`stub_files: []`).

## Traceability

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "question-events-end-to-end#AC-1":
    tests:
      - "integrations/specsmd/src/metrics/questions/question-events-end-to-end.test.ts::question events end to end > ask, inbox and answer through aidlc-run give question latency in aidlc-metrics intent"
  "question-events-end-to-end#AC-2":
    tests:
      - "integrations/specsmd/src/metrics/questions/events.test.ts::readEventLog and the question writer > folds shown and answered lines of the writer into asked, shown and answered times"
      - "integrations/specsmd/src/metrics/questions/events.test.ts::readEventLog and the question writer > property: every line shape that the writer appends parses to the same state as foldLog"
      - "integrations/specsmd/src/metrics/questions/events.test.ts::readEventLog > reads question records with kind and ask, show and answer times"
  "metrics-accuracy-fixes#AC-1":
    tests:
      - "integrations/specsmd/src/metrics/metrics-accuracy.test.ts::metrics accuracy: reader errors are reported > refuses an intent whose directory cannot be inspected with exit 3 naming the path and the cause, not as missing"
      - "integrations/specsmd/src/metrics/metrics-accuracy.test.ts::metrics accuracy: reader errors are reported > refuses an event log that cannot be read with exit 3 naming the path and the cause"
      - "integrations/specsmd/src/metrics/metrics-accuracy.test.ts::metrics accuracy: reader errors are reported > refuses a bolt document with unparseable frontmatter with exit 3 naming the file"
      - "integrations/specsmd/src/metrics/metrics-accuracy.test.ts::metrics accuracy: reader errors are reported > refuses a requirements document with unparseable frontmatter with exit 3 naming the file"
      - "integrations/specsmd/src/metrics/metrics-accuracy.test.ts::metrics accuracy: reader errors are reported > counts a question with inverted times in questions.skipped_lines and leaves it out of the latencies"
      - "integrations/specsmd/src/metrics/metrics-accuracy.test.ts::metrics accuracy: reader errors are reported > counts a question with an unparseable time in questions.skipped_lines and leaves it out of the latencies"
  "metrics-accuracy-fixes#AC-2":
    tests:
      - "integrations/specsmd/src/metrics/metrics-accuracy.test.ts::metrics accuracy: times without an offset are UTC > reads bolt started and completed without an offset as UTC"
      - "integrations/specsmd/src/metrics/metrics-accuracy.test.ts::metrics accuracy: times without an offset are UTC > reads question times without an offset as UTC"
      - "integrations/specsmd/src/metrics/metrics-accuracy.test.ts::metrics accuracy: times without an offset are UTC > property: a frontmatter time without an offset is the same instant as the same text with the suffix Z"
      - "integrations/specsmd/src/metrics/metrics-accuracy.test.ts::metrics accuracy: shallow clone > measures a range of a shallow clone that does not reach a shallow commit and refuses one that does naming the shallow clone"
      - "integrations/specsmd/src/metrics/metrics-accuracy.test.ts::metrics accuracy: merge subjects name their branch > counts the branch of integrate <branch> with as mentioned and not the placeholder topic"
      - "integrations/specsmd/src/metrics/metrics-accuracy.test.ts::metrics accuracy: symlinked inputs are refused > refuses a symlinked bolt document, event log and run record with exit 3 naming the path"
      - "integrations/specsmd/src/metrics/metrics-accuracy.test.ts::metrics accuracy: durations are whole seconds > reports latency and worker idle time in whole seconds rounded"
      - "integrations/specsmd/src/metrics/metrics-accuracy.test.ts::metrics accuracy: durations are whole seconds > property: every reported duration is a whole number of seconds"
      - "integrations/specsmd/src/metrics/metrics-accuracy.test.ts::metrics accuracy: bolts are addressed by their directory > reads run records and waves of a bolt by its directory name when the frontmatter id differs"
      - "integrations/specsmd/src/metrics/metrics-accuracy.test.ts::metrics accuracy: worktree spellings > counts a relative and an absolute spelling of one worktree once"
      - "integrations/specsmd/src/metrics/questions/events.test.ts::readEventLog and the question writer > property: a question asked, shown and answered at t1 <= t2 <= t3 is read with exactly these times"
  "metrics-accuracy-fixes#AC-3":
    tests:
      - "integrations/specsmd/src/metrics/questions/events.test.ts::readEventLog and the question writer > folds shown and answered lines of the writer into asked, shown and answered times"
      - "integrations/specsmd/src/metrics/questions/question-events-end-to-end.test.ts::question events end to end > ask, inbox and answer through aidlc-run give question latency in aidlc-metrics intent"
      - "integrations/specsmd/src/metrics/metrics-accuracy.test.ts::metrics accuracy: reader errors are reported > counts a question with inverted times in questions.skipped_lines and leaves it out of the latencies"
      - "integrations/specsmd/src/metrics/metrics-accuracy.test.ts::metrics accuracy: reader errors are reported > refuses an intent whose directory cannot be inspected with exit 3 naming the path and the cause, not as missing"
      - "integrations/specsmd/src/metrics/metrics-accuracy.test.ts::metrics accuracy: reader errors are reported > refuses a bolt document with unparseable frontmatter with exit 3 naming the file"
      - "integrations/specsmd/src/metrics/metrics-accuracy.test.ts::metrics accuracy: plain table > prints in the value column of the plain table exactly the JSON value of every metric, summaries and lists included"
      - "integrations/specsmd/src/metrics/metrics-accuracy.test.ts::metrics accuracy: times without an offset are UTC > reads bolt started and completed without an offset as UTC"
      - "integrations/specsmd/src/metrics/metrics-accuracy.test.ts::metrics accuracy: shallow clone > measures a range of a shallow clone that does not reach a shallow commit and refuses one that does naming the shallow clone"
      - "integrations/specsmd/src/metrics/metrics-accuracy.test.ts::metrics accuracy: merge subjects name their branch > counts the branch of integrate <branch> with as mentioned and not the placeholder topic"
      - "integrations/specsmd/src/metrics/metrics-accuracy.test.ts::metrics accuracy: worktree spellings > counts a relative and an absolute spelling of one worktree once"
      - "integrations/specsmd/src/metrics/metrics-accuracy.test.ts::metrics accuracy: durations are whole seconds > reports latency and worker idle time in whole seconds rounded"
      - "integrations/specsmd/src/metrics/metrics-accuracy.test.ts::metrics accuracy: bolts are addressed by their directory > reads run records and waves of a bolt by its directory name when the frontmatter id differs"
      - "integrations/specsmd/src/metrics/metrics-accuracy.test.ts::metrics accuracy: symlinked inputs are refused > refuses a symlinked bolt document, event log and run record with exit 3 naming the path"
properties:
  - { ref: "question-events-end-to-end#AC-2", test: "integrations/specsmd/src/metrics/questions/events.test.ts::readEventLog and the question writer > property: every line shape that the writer appends parses to the same state as foldLog" }
  - { ref: "metrics-accuracy-fixes#AC-2", test: "integrations/specsmd/src/metrics/questions/events.test.ts::readEventLog and the question writer > property: a question asked, shown and answered at t1 <= t2 <= t3 is read with exactly these times" }
  - { ref: "metrics-accuracy-fixes#AC-2", test: "integrations/specsmd/src/metrics/metrics-accuracy.test.ts::metrics accuracy: times without an offset are UTC > property: a frontmatter time without an offset is the same instant as the same text with the suffix Z" }
  - { ref: "metrics-accuracy-fixes#AC-2", test: "integrations/specsmd/src/metrics/metrics-accuracy.test.ts::metrics accuracy: durations are whole seconds > property: every reported duration is a whole number of seconds" }
extensions: {}
```

## Properties

- `question-events-end-to-end#AC-2`: for any log of writer lines (question, 0-2 shown, 0-2 answered, 0-2 delivery
  lines at non-decreasing times, kind any decision kind or `null`), `readEventLog` returns the id, kind
  (`unclassified` for `null`), asked, shown and answered times of `foldLog`, and no skipped lines -
  `integrations/specsmd/src/metrics/questions/events.test.ts::readEventLog and the question writer > property: every line shape that the writer appends parses to the same state as foldLog`;
  generator: up to 12 questions, offsets 0-600 s, 200 runs.
- `metrics-accuracy-fixes#AC-2`: for any t1 <= t2 <= t3 appended as question, shown and answered lines,
  `readEventLog` returns exactly t1, t2, t3 -
  `integrations/specsmd/src/metrics/questions/events.test.ts::readEventLog and the question writer > property: a question asked, shown and answered at t1 <= t2 <= t3 is read with exactly these times`;
  generator: t1 within +-1 day of the writer clock, gaps 0-1 day, 200 runs.
- `metrics-accuracy-fixes#AC-2`: for any frontmatter time without an offset (seconds or milliseconds, quoted or
  plain), the bolt measured from it to the same instant plus 1 h with `Z` lasts 3600 s under `TZ=Asia/Tokyo` -
  `integrations/specsmd/src/metrics/metrics-accuracy.test.ts::metrics accuracy: times without an offset are UTC > property: a frontmatter time without an offset is the same instant as the same text with the suffix Z`;
  generator: any second of 2026, 25 runs (one repository per run).
- `metrics-accuracy-fixes#AC-2`: for any 1-6 answered questions with millisecond times, the p50 and max of both
  latencies and `questions.worker_idle_s` are integers -
  `integrations/specsmd/src/metrics/metrics-accuracy.test.ts::metrics accuracy: durations are whole seconds > property: every reported duration is a whole number of seconds`;
  generator: asked within one day, gaps 0-600000 ms, 50 runs.

## Manual Criteria

- `metrics-accuracy-fixes#AC-3` (recording part): each of the 20 finding ids has to be recorded with exactly one
  settlement in `vc-03-implementation-notes.md`. This is a document check and cannot be automated here; it is checked
  at stage 3 (implementation notes) and at CP-C. The `fixed` settlements are covered by the repro tests listed in
  the traceability block.

## Finding repro tests

These are the repro tests for findings settled `fixed` in the triage table of `vc-01-plan.md`. They are not verify-loop
extensions. Every test listed fails by assertion against the topic-branch code.

- `f-85351b7b6bff` (reader expects inline times, writer appends lines) - `events.test.ts::readEventLog and the question writer > folds shown and answered lines of the writer into asked, shown and answered times`, both properties of that block, `question-events-end-to-end.test.ts::question events end to end > ask, inbox and answer through aidlc-run give question latency in aidlc-metrics intent`
- `f-0156446c7508` (question with bad times vanishes) - `metrics-accuracy.test.ts::metrics accuracy: reader errors are reported > counts a question with inverted times in questions.skipped_lines and leaves it out of the latencies`, `... > counts a question with an unparseable time in questions.skipped_lines and leaves it out of the latencies`
- `f-00f18a5680dc` (stat error reported as "does not exist") - `metrics-accuracy.test.ts::metrics accuracy: reader errors are reported > refuses an intent whose directory cannot be inspected with exit 3 naming the path and the cause, not as missing`; the same decision is exercised by `... > refuses an event log that cannot be read with exit 3 naming the path and the cause`
- `f-09a23d053104` (unparseable frontmatter disappears) - `metrics-accuracy.test.ts::metrics accuracy: reader errors are reported > refuses a bolt document with unparseable frontmatter with exit 3 naming the file`, `... > refuses a requirements document with unparseable frontmatter with exit 3 naming the file`
- `f-23bcb75a7b24` (plain table test compares only numbers) - `metrics-accuracy.test.ts::metrics accuracy: plain table > prints in the value column of the plain table exactly the JSON value of every metric, summaries and lists included`
- `f-38597aae7e78` (bolt time without offset read as local) - `metrics-accuracy.test.ts::metrics accuracy: times without an offset are UTC > reads bolt started and completed without an offset as UTC`, the property of that block, `... > reads question times without an offset as UTC`
- `f-6aa814cb55d1`, `f-e447a073cf45` (every run in a shallow clone refused) - `metrics-accuracy.test.ts::metrics accuracy: shallow clone > measures a range of a shallow clone that does not reach a shallow commit and refuses one that does naming the shallow clone`
- `f-6cf6274b9123`, `f-f69adb3519e6` (`integrate <branch> with` drops the branch) - `metrics-accuracy.test.ts::metrics accuracy: merge subjects name their branch > counts the branch of integrate <branch> with as mentioned and not the placeholder topic`
- `f-81da41116a16` (relative and absolute worktree counted twice) - `metrics-accuracy.test.ts::metrics accuracy: worktree spellings > counts a relative and an absolute spelling of one worktree once`
- `f-aa5d534ab13b` (durations fractional) - `metrics-accuracy.test.ts::metrics accuracy: durations are whole seconds > reports latency and worker idle time in whole seconds rounded`, the property of that block
- `f-bc3f94193f0a` (run records looked up by frontmatter id) - `metrics-accuracy.test.ts::metrics accuracy: bolts are addressed by their directory > reads run records and waves of a bolt by its directory name when the frontmatter id differs`
- `f-d398ce67bae4` (symlinked inputs read) - `metrics-accuracy.test.ts::metrics accuracy: symlinked inputs are refused > refuses a symlinked bolt document, event log and run record with exit 3 naming the path`
- No test: `f-27940cb705f4`, `f-78224eed6317`, `f-7933983ba3ca`, `f-998c545aa170`, `f-cab94e13b1f0` (accepted).
  `f-93ebe9161085` is to be checked at stage 3, as stated in the plan.

## Extensions

None yet.
