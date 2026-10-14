---
stage: plan
bolt: gate-report-history-attempts-ba4ddd98
created: 2026-10-11T13:50:00Z
---

# Plan - gate-report-history

## Objective

Make gate report files append-only: `red` and `green` take the next free attempt number of the round instead of a
counter that `aidlc-gate resume` resets, and `aidlc-gate report` lists every attempt. Fix the three findings deferred by
bolt `checkpoint-reject-gate-eaffd9bd` in `rejectCheckpoint` and `failAttempt`. Stories: gate-report-attempt-numbers,
checkpoint-reject-followups (FR-3).

## Criteria

Copied verbatim from the story files.

### gate-report-attempt-numbers

- `gate-report-attempt-numbers#AC-1`: **Given** a green attempt failed, then `aidlc-gate resume`, then green again, **When** the second green writes its report, **Then** it uses the next free attempt number and the first report is unchanged
- `gate-report-attempt-numbers#AC-2`: **Given** several attempts of red and green in a round, **When** `aidlc-gate report` runs, **Then** every attempt is listed
- Edge cases: none in the story; the plan adds the following (see interpretations 2 and 3):
  - `gate-report-attempt-numbers#EC-1`: red attempts exhausted (exit 6), then `resume`, then red again -> the new red report gets the next free number and the earlier red reports are unchanged
  - `gate-report-attempt-numbers#EC-2`: report files of a round with a gap in the numbering (for example `green-1-1.json` and `green-1-3.json`) -> the next attempt is highest + 1, never a gap number
  - `gate-report-attempt-numbers#EC-3`: after `resume` the attempt budget restarts (`max_green_attempts` counts failures after the resume), while the report number keeps growing -> one failure after the resume exits 3, not 6, and its report is a new file

### checkpoint-reject-followups

- `checkpoint-reject-followups#AC-1`: **Given** f-141ab642e1ed, f-a9b11f6ad75e and f-aba0d8709fa8 of memory-bank/bolts/checkpoint-reject-gate-eaffd9bd/verification/findings.json, **When** the bolt completes, **Then** each is fixed with a test
- Edge cases: none in the story; the plan states what "fixed" means for each finding (interpretation 4):
  - `checkpoint-reject-followups#EC-1` (f-141ab642e1ed): the escalation summary of an exhausted `red`/`green` counter no longer states the counter as a number of failures; after a CP-B reject that consumed one passing red, the summary does not say `failed N times` with N greater than the number of failed runs
  - `checkpoint-reject-followups#EC-2` (f-a9b11f6ad75e): CP-B reject in phase `locking` with `lock_pending` false and no `verification/test-lock.json` -> condition error (exit 3) that names the missing lock file; state unchanged, nothing archived
  - `checkpoint-reject-followups#EC-3` (f-aba0d8709fa8): `saveState` fails and the restore of the archived lock fails too -> the raised error carries both causes and names the archive path

## Scope

Profile: `ts`

- `production_globs`: profile default `integrations/specsmd/src/**/*.ts`; the bolt writes only under `integrations/specsmd/src/gate/**`
  (`loop/commands-gates.ts`, `loop/commands-lifecycle.ts`, `loop/commands-control.ts` if needed).
- `test_globs`: profile defaults.
- `stub_files`: none. The behavior is reached through the existing commands `red`, `green`, `resume`, `report`,
  `checkpoint --reject`; the planned tests fail on assertions about report files, exit codes and messages.
- Public interfaces touched: names of `verification/gates/red-<round>-<n>.json` and `green-<round>-<n>.json` (the number
  is the next free one in the round, not `counter + 1`); the `attempt` field of the gate report and of the command
  result; the escalation `summary` text of `kind: attempts`; the error message of `checkpoint --reject` for a missing or
  unrestorable lock. No schema change.

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `gate-report-attempt-numbers#AC-1` | `integrations/specsmd/src/gate/loop/commands-gate-report-history.test.ts` :: `gate-report-attempt-numbers AC-1 green after resume gets the next free attempt number and keeps the first report` | |
| `gate-report-attempt-numbers#AC-2` | manual | Already true before the change: `report` reads every `red|green-<round>-<n>.json` (`report.ts` `readGates`), so a planned test cannot fail at red. Covered by an unplanned regression test in the same file; checked at CP-C. |
| `gate-report-attempt-numbers#EC-1` | `integrations/specsmd/src/gate/loop/commands-gate-report-history.test.ts` :: `gate-report-attempt-numbers EC-1 red after resume gets the next free attempt number` | |
| `gate-report-attempt-numbers#EC-2` | `integrations/specsmd/src/gate/loop/commands-gate-report-history.test.ts` :: `gate-report-attempt-numbers EC-2 numbering gap continues after the highest number` | |
| `gate-report-attempt-numbers#EC-3` | `integrations/specsmd/src/gate/loop/commands-gate-report-history.test.ts` :: `gate-report-attempt-numbers EC-3 attempt budget restarts after resume while numbers keep growing` | |
| `checkpoint-reject-followups#AC-1` | `integrations/specsmd/src/gate/loop/commands-checkpoint-reject-followups.test.ts` :: `checkpoint-reject-followups EC-1 escalation summary does not overstate failures after a CP-B reject`; `integrations/specsmd/src/gate/loop/commands-checkpoint-reject-followups.test.ts` :: `checkpoint-reject-followups EC-2 reject with a missing lock file names the file`; `integrations/specsmd/src/gate/loop/commands-checkpoint-reject-followups.test.ts` :: `checkpoint-reject-followups EC-3 failed restore keeps the save error and names the archive` | one test per finding |
| `checkpoint-reject-followups#EC-1` | `integrations/specsmd/src/gate/loop/commands-checkpoint-reject-followups.test.ts` :: `checkpoint-reject-followups EC-1 escalation summary does not overstate failures after a CP-B reject` | |
| `checkpoint-reject-followups#EC-2` | `integrations/specsmd/src/gate/loop/commands-checkpoint-reject-followups.test.ts` :: `checkpoint-reject-followups EC-2 reject with a missing lock file names the file` | |
| `checkpoint-reject-followups#EC-3` | `integrations/specsmd/src/gate/loop/commands-checkpoint-reject-followups.test.ts` :: `checkpoint-reject-followups EC-3 failed restore keeps the save error and names the archive` | |

Tests run the gate CLI in process against a fixture bolt in a temporary repository (helpers of
`integrations/specsmd/src/gate/loop/test-helpers.ts`, as `commands-checkpoint-reject.test.ts` does). EC-3 of the second
story needs two consecutive I/O failures; the test author injects them with a module mock of the file system calls, not
with changes to production code.

## Properties

- For any set of existing report files `<gate>-<round>-<n>.json` in a round, the report number chosen by the next
  `<gate>` run SHALL be greater than every existing `<n>` of that gate and round (covered by EC-1, EC-2 and AC-1).

## Security Surface

- Entry points: `--bolt` and the gate command names; report file names are generated, not taken from input.
- Trust boundaries: the existing files in `verification/gates/` are scanned for numbers; names that do not match
  `<gate>-<round>-<n>.json` are ignored.
- Sinks: creation of `verification/gates/<gate>-<round>-<n>.json` (must not truncate an existing file); rename of the
  lock file in the reject; error messages that contain repository-relative paths.

## Loop Overrides

none

## Interpretations Recorded for CP-A

1. The report number is `max(counter, highest existing number of the gate in the round) + 1`. The attempt counter in
   `state.attempts` keeps its meaning (budget of failed attempts, reset by `resume`, raised by a CP-B reject); only the
   number used for the file name and the `attempt` field comes from the directory scan, as `rejectCheckpoint` already
   does for red.
2. EC-1 to EC-3 of `gate-report-attempt-numbers` are added by the plan, because the story names only green.
3. `gate-report-attempt-numbers#AC-2` is `manual` (non-regression; already true). An unplanned regression test with
   several red and green attempts in two rounds checks that `report` lists them all, ordered by round and attempt.
4. f-141ab642e1ed is fixed in the wording: the summary names an attempt number and the limit of attempts instead of a
   count of failures (`<gate> gate failed on attempt N (limit M attempts)`); the counter semantics stay unchanged.
   f-a9b11f6ad75e is fixed for the reject only; the same blind spot of the approve path (state-only guard) is not part of
   the finding's claim and stays out of this bolt. f-aba0d8709fa8: the raised error is a `StateInvalidError` (exit 4)
   with an `AggregateError` cause of both failures and the archive path in the message.
5. `owned_paths` of the bolt: `integrations/specsmd/src/gate/**` (production and tests).

## Prior Decisions

none (`memory-bank/standards/decision-index.md` does not exist)
