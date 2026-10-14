---
stage: test
bolt: gate-report-history-attempts-ba4ddd98
created: 2026-10-11T14:10:00Z
---

# Test Plan - gate-report-history

## Summary

Two test files, 8 tests: 7 planned (one per automated criterion, names starting with the story slug and the criterion)
and 1 unplanned regression. No property tests (the plan states none; the stated invariant is covered by AC-1, EC-1 and
EC-2). No stubs: the behavior is reached through the existing commands `red`, `green`, `resume`, `report` and
`checkpoint --reject`, run in process against a fixture bolt in a temporary git repository (`Project` from
`src/gate/loop/test-helpers.ts`). Each planned test fails at red on an assertion about attempt numbers, report files,
exit codes or messages. The tests are top-level `it` calls, so the full test name is the title.

EC-3 of `checkpoint-reject-followups` injects two I/O failures with a narrow module mock of `node:fs/promises`: while
armed, only the rename that stores `state.json` and the rename that restores an archived lock fail; every other call is
the real one.

## Tests

- `integrations/specsmd/src/gate/loop/commands-gate-report-history.test.ts`
  - `gate-report-attempt-numbers` AC-1, EC-1, EC-2, EC-3: next free number after `resume` for green and red, first
    reports byte-identical, gap in numbering continues after the highest number, budget restart after `resume`
    (exit 3, not 6) with a new report file.
  - Unplanned regression for `gate-report-attempt-numbers#AC-2`: `report` lists every red and green attempt of two
    rounds, ordered by round, gate and attempt.
- `integrations/specsmd/src/gate/loop/commands-checkpoint-reject-followups.test.ts`
  - `checkpoint-reject-followups` EC-1 (f-141ab642e1ed): escalation summary names the attempt and the limit, not
    `failed N times`. EC-2 (f-a9b11f6ad75e): reject without lock file exits 3, names `test-lock.json`, changes
    nothing. EC-3 (f-aba0d8709fa8): failed save plus failed restore exits 4 and names the archive path.

## Stubs

none

## Traceability

The gates read exactly one fenced block with the info string `yaml aidlc-traceability` from this file, so keep a
single block and keep its keys unchanged. Test ids are `<file>::<full test name>`: the vitest full name joins the
describe and test titles with ` > `; Go uses `TestName/subtest`. Every criterion from `vc-01-plan.md` appears under
`criteria` with either `tests` or a `manual` reason. `criteria` stays a flat map keyed by criterion reference however
many criteria the bolt has; it is not split or paginated. Write `properties: []` when there are no property tests and
`extensions: {}` until the verify loop adds entries.

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "gate-report-attempt-numbers#AC-1": { tests: ["integrations/specsmd/src/gate/loop/commands-gate-report-history.test.ts::gate-report-attempt-numbers AC-1 green after resume gets the next free attempt number and keeps the first report"] }
  "gate-report-attempt-numbers#AC-2": { manual: "already true before the change: report reads every red|green-<round>-<n>.json (report.ts readGates), so a planned test cannot fail at red; covered by an unplanned regression test and checked at CP-C" }
  "gate-report-attempt-numbers#EC-1": { tests: ["integrations/specsmd/src/gate/loop/commands-gate-report-history.test.ts::gate-report-attempt-numbers EC-1 red after resume gets the next free attempt number"] }
  "gate-report-attempt-numbers#EC-2": { tests: ["integrations/specsmd/src/gate/loop/commands-gate-report-history.test.ts::gate-report-attempt-numbers EC-2 numbering gap continues after the highest number"] }
  "gate-report-attempt-numbers#EC-3": { tests: ["integrations/specsmd/src/gate/loop/commands-gate-report-history.test.ts::gate-report-attempt-numbers EC-3 attempt budget restarts after resume while numbers keep growing"] }
  "checkpoint-reject-followups#AC-1": { tests: ["integrations/specsmd/src/gate/loop/commands-checkpoint-reject-followups.test.ts::checkpoint-reject-followups EC-1 escalation summary does not overstate failures after a CP-B reject", "integrations/specsmd/src/gate/loop/commands-checkpoint-reject-followups.test.ts::checkpoint-reject-followups EC-2 reject with a missing lock file names the file", "integrations/specsmd/src/gate/loop/commands-checkpoint-reject-followups.test.ts::checkpoint-reject-followups EC-3 failed restore keeps the save error and names the archive"] }
  "checkpoint-reject-followups#EC-1": { tests: ["integrations/specsmd/src/gate/loop/commands-checkpoint-reject-followups.test.ts::checkpoint-reject-followups EC-1 escalation summary does not overstate failures after a CP-B reject"] }
  "checkpoint-reject-followups#EC-2": { tests: ["integrations/specsmd/src/gate/loop/commands-checkpoint-reject-followups.test.ts::checkpoint-reject-followups EC-2 reject with a missing lock file names the file"] }
  "checkpoint-reject-followups#EC-3": { tests: ["integrations/specsmd/src/gate/loop/commands-checkpoint-reject-followups.test.ts::checkpoint-reject-followups EC-3 failed restore keeps the save error and names the archive"] }
properties: []
extensions:
  "f-0ba092aa72ab": { tests: ["integrations/specsmd/src/gate/loop/commands-gate-report-history-fixes.test.ts::gate-report-history fixes f-0ba092aa72ab f-4ab2dc79048e escalation summary names the report attempt and the budget after resume"], epoch: 2 }
  "f-4ab2dc79048e": { tests: ["integrations/specsmd/src/gate/loop/commands-gate-report-history-fixes.test.ts::gate-report-history fixes f-0ba092aa72ab f-4ab2dc79048e escalation summary names the report attempt and the budget after resume"], epoch: 2 }
  "f-ed25a9fcad92": { tests: ["integrations/specsmd/src/gate/loop/commands-gate-report-history-fixes.test.ts::gate-report-history fixes f-ed25a9fcad92 f-c32b3570d00c red budget after resume counts only the consumed passing red on CP-B reject"], epoch: 2 }
  "f-c32b3570d00c": { tests: ["integrations/specsmd/src/gate/loop/commands-gate-report-history-fixes.test.ts::gate-report-history fixes f-ed25a9fcad92 f-c32b3570d00c red budget after resume counts only the consumed passing red on CP-B reject"], epoch: 2 }
  "f-f4b252e588c6": { tests: ["integrations/specsmd/src/gate/loop/commands-gate-report-history-fixes.test.ts::gate-report-history fixes f-f4b252e588c6 failed restore reports both the save and the restore failure and the archive path"], epoch: 2 }
  "f-ff4f10b6dad3": { tests: ["integrations/specsmd/src/gate/loop/commands-gate-report-history-fixes.test.ts::gate-report-history fixes f-ff4f10b6dad3 green with a regular file instead of the gates directory names the path", "integrations/specsmd/src/gate/loop/commands-gate-report-history-fixes.test.ts::gate-report-history fixes f-ff4f10b6dad3 red with a regular file instead of the gates directory names the path"], epoch: 2 }
```

## Properties

none

## Manual Criteria

- `gate-report-attempt-numbers#AC-2`: already true before the change, so a test cannot fail at red; an unplanned
  regression test (`report lists every red and green attempt of several rounds ordered by round, gate and attempt`)
  guards it; checked at CP-C

## Extensions

- `f-0ba092aa72ab` (epoch 2): Escalation summary names the budget counter as the attempt number - `integrations/specsmd/src/gate/loop/commands-gate-report-history-fixes.test.ts::gate-report-history fixes f-0ba092aa72ab f-4ab2dc79048e escalation summary names the report attempt and the budget after resume`
- `f-4ab2dc79048e` (epoch 2): Escalation summary attempt number differs from the report attempt after resume - `integrations/specsmd/src/gate/loop/commands-gate-report-history-fixes.test.ts::gate-report-history fixes f-0ba092aa72ab f-4ab2dc79048e escalation summary names the report attempt and the budget after resume`
- `f-ed25a9fcad92` (epoch 2): CP-B reject after resume sets the red budget counter to the file number - `integrations/specsmd/src/gate/loop/commands-gate-report-history-fixes.test.ts::gate-report-history fixes f-ed25a9fcad92 f-c32b3570d00c red budget after resume counts only the consumed passing red on CP-B reject`
- `f-c32b3570d00c` (epoch 2): CP-B reject after resume raises the red budget to the highest report number - `integrations/specsmd/src/gate/loop/commands-gate-report-history-fixes.test.ts::gate-report-history fixes f-ed25a9fcad92 f-c32b3570d00c red budget after resume counts only the consumed passing red on CP-B reject`
- `f-f4b252e588c6` (epoch 2): EC-3 test does not observe that the save error is kept (not-reproduced: passes against current code) - `integrations/specsmd/src/gate/loop/commands-gate-report-history-fixes.test.ts::gate-report-history fixes f-f4b252e588c6 failed restore reports both the save and the restore failure and the archive path`
- `f-ff4f10b6dad3` (epoch 2): highestNumbered rethrows non-ENOENT readdir errors without context - `integrations/specsmd/src/gate/loop/commands-gate-report-history-fixes.test.ts::gate-report-history fixes f-ff4f10b6dad3 green with a regular file instead of the gates directory names the path`, `integrations/specsmd/src/gate/loop/commands-gate-report-history-fixes.test.ts::gate-report-history fixes f-ff4f10b6dad3 red with a regular file instead of the gates directory names the path`
