---
stage: report
bolt: gate-report-history-attempts-ba4ddd98
created: 2026-10-11T18:30:00Z
---

# Verification Report - gate-report-history

Source: `aidlc-gate report --bolt gate-report-history-attempts-ba4ddd98 --json`. The detailed finding list is in
`review-findings.md`.

## Summary

- **Bolt**: gate-report-history-attempts-ba4ddd98
- **Base commit**: a6fea6f37979e28621c5a2d02a13498e81271ac0
- **Reviewed tree**: 19b55b8bf5ea94c3ce1335d154d7e351d73e46ed (green-1-1)
- **Rounds**: 2 (extra rounds granted: 1)
- **Last decision**: done (clean)
- **Findings**: 0 OPEN, 5 FIXED, 0 REFUTED, 5 ACCEPTED (3 accepted, 2 deferred)

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 6 | 0 | done | clean |
| 2 | ok | ok | ok | 4 | 0 | done | clean |

Round 2 was an extra round granted by the standing delegation to fix the round 1 findings (5 of 6 fixed by round 2).

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 0 | pass (planned, 7 tests failed on assertions) | `verification/gates/red-0-1.json` |
| green | 0 | 1 | 3 | fail: `git-hook-wrappers.test.ts` mode 775 instead of 755 (work tree umask; modes normalized, no content change) | `verification/gates/green-0-1.json` |
| green | 0 | 2 | 3 | fail: coverage step, 2 test files failed under machine load (load average above 40) | `verification/gates/green-0-2.json` |
| green | 0 | 3 | 3 | fail: test command exit 1 without a failing test name under the same load; escalated (exit 6) | `verification/gates/green-0-3.json` |
| green | 0 | 4 | 0 | pass, after `resume` | `verification/gates/green-0-4.json` |
| red | 1 | 1 | 0 | pass (findings mode) | `verification/gates/red-1-1.json` |
| green | 1 | 1 | 0 | pass | `verification/gates/green-1-1.json` |

- The sequence green-0-1 to green-0-4 is the acceptance scenario of `gate-report-attempt-numbers#AC-1` on the
  bolt's own loop: after `resume` the next green got the next free number and green-0-3 was not overwritten.
- A full `npx vitest run` at moderate load passed 189 files / 3395 tests, which confirms the failed attempts 2 and 3
  were load-induced.
- Changed-line coverage: 0.9643 (round 0), 1 (round 1) (threshold 0.8)
- Stability runs: 3 (config), flaky tests: none
- Mutation (advisory): not run

## Findings by Status

### OPEN

None

### FIXED

- f-0ba092aa72ab (low): escalation summary names the budget counter as the attempt number; repro test `commands-gate-report-history-fixes.test.ts`, fixed in round 1 fix loop
- f-4ab2dc79048e (low): escalation summary attempt differs from the report attempt after resume; same test
- f-ed25a9fcad92 (medium): CP-B reject after resume sets the red budget to the file number; repro test of the same file
- f-c32b3570d00c (low): same cause as f-ed25a9fcad92
- f-ff4f10b6dad3 (low): non-ENOENT readdir errors without context; repro tests for red and green

### REFUTED

None

### ACCEPTED

- f-f4b252e588c6 (medium), accepted, Egor Morozov: not reproduced; the added test asserts both injected failure texts and the archive path and passes; the locked EC-3 test stays as it is.
- f-f5437554af65 (medium), accepted, Egor Morozov: the never-a-gap invariant is covered by example tests EC-1, EC-2 and AC-1; no property-test library is used in the gate tests.
- f-cde0304cc20b (low), accepted, Egor Morozov: documentation only; the "Fix round 1" section of `vc-03-implementation-notes.md` states the new wording and the conflict.
- f-7cc8dd46cb14 (low), deferred, Egor Morozov: follow-up: cap or reword the used-budget figure of the escalation summary after a CP-B reject so that it cannot exceed the limit.
- f-1d4f73ac58c1 (low), deferred, Egor Morozov: follow-up: wrap the mkdir of the gates directory in `checkpoint --reject` into a `ConditionError` that names the directory.

### Pre-existing

None

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 264 files | CP-B Egor Morozov |
| 2 | extension | f-0ba092aa72ab, f-4ab2dc79048e, f-c32b3570d00c, f-ed25a9fcad92, f-f4b252e588c6, f-ff4f10b6dad3 | `commands-gate-report-history-fixes.test.ts` | gate |
| 3 | amendment | conflict c-3d730896c181 (test-wrong) | `commands-checkpoint-reject-followups.test.ts` | Egor Morozov |

Amendment epoch 3: the `limit 2` assertion of `checkpoint-reject-followups EC-1` became `budget <n> of 2`, because the
summary format chosen for the fix round (`<gate> gate failed on attempt <n> (attempt budget <c> of <limit> used)`) has no
word `limit`.

## Residual Risks

- The two deferred findings (above) are low-severity message and error-class issues; escalation behavior is correct.
- The three deferred or accepted items are tracked in `review-findings.md` for the next gate bolt.
- Gate attempts 2 and 3 of round 0 failed because of machine load, not code; the budget rule restarted with `resume`.

## Manual Criteria

- `gate-report-attempt-numbers#AC-2`: already true before the change (`report.ts` reads every report file); checked by
  the unplanned regression test `report lists every red and green attempt of several rounds ordered by round, gate and
  attempt` (passing) and by the report of this bolt, which lists red/green attempts 1 to 4 of round 0. Result: met.

## CP-C Options

1 - **Approve**: record `aidlc-gate checkpoint --bolt gate-report-history-attempts-ba4ddd98 --name report --approved-by <human>`, then run `aidlc-gate complete-check` and `bolt-complete.cjs`
2 - **Fix now**: one more extra round is not available (`max_extra_rounds` 1 used)
3 - **Accept**: as recorded above
4 - **Defer**: as recorded above
