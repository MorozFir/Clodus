---
stage: implement
bolt: lock-test-names-skip-markers
created: 2026-10-11T17:50:00Z
---

# Implementation Notes - lock-test-names

Describe what changed and why, without code.

## Summary

Conditional skips (`skipIf`, `runIf`) are now default skip markers; a runner-listed file whose scanned tests are all
conditionally skipped keeps `names_source: runner` with no tests; the static scanner recognises regex literals and uses
a second, regex-blanked view only for call, argument and body bounds. Locked tests of the three new/amended files pass.

## Files Changed

- [x] `integrations/specsmd/src/gate/tests/config.ts` - default skip patterns gain `.skipIf(` and `.runIf(` after `xit(`.
- [x] `integrations/specsmd/src/gate/tests/lock.ts` - `snapshotTestFiles` records a file absent from a successful runner
  listing as `runner`, `tests: []`, `unresolved_titles: 0` when the scan finds at least one test and every scanned name is
  in `conditionalTestNames`; other files are scanned as before. Go code untouched.
- [x] `integrations/specsmd/src/gate/tests/test-scan.ts` - the lexer gains a regex-literal mode that produces a
  `structure` view (regex contents blanked); `jsTests` uses it for `closeParen`, `argumentEnd`, `bodyRange` and the
  callback search. Heads, titles, assertion counts, catch-all counts and literal extraction keep the old views; skip counts use the
  compact view added in fix round 1.

## Decisions

- **Separate lexing pass for the structural view**: the old view is unchanged when a regex contains a quote, so counts of
  existing locked files do not change; the structural view is computed by a second pass with regex detection on.
- **Regex start rule**: as in the plan (previous significant character or previous keyword); a line break before the
  closing `/` leaves the `/` as an operator. Closing parenthesis, bracket and identifiers before `/` mean division.
- **Conditional lookup computed for every scanned file**: the same result feeds the map for the additive check and the
  all-conditional test.

## Deviations

None.

## Conflicts Raised

None raised through the conflict command. Report: the existing `src/gate/tests/config.test.ts` (test "parseVerificationConfig
(AC-1) > fills the assertion and skip patterns of design 4.13 when the profile omits them") pins the old default list
ending at `xit(`, and fails with the new defaults required by plan item 1. It is not edited here; it needs a human decision.

## Green Gate

- Last green report: `verification/gates/green-0-3.json`, exit 0 (see Green Gate Attempts).
- Attempts in this round: 3 (green-0-1, green-0-2 failed under load; green-0-3 passed).

## Dependencies Added

None.

## Developer Notes

Skip patterns are literal substrings matched on the compact code view (fix round 1), so `it.skipIf (` with a space is
counted; a project pattern that itself contains such a blank does not match (f-71678f89efe6, accepted).

## Green Gate Attempts

- green-0-1: exit 3, coverage step only (17 failures, 3 errors in the coverage run under swap, load average 71, other
  worktrees running their gates); build, typecheck, lint, test and stability passed.
- A second run was stopped by the session for low memory before it recorded an attempt.
- green-0-2: exit 3, test step: six timing-sensitive tests (hook latency, launcher start-up, e2e scenarios) under load
  37-41; `test/e2e/clean-pass.test.ts` passes alone. Decision (Egor Morozov through the coordinator): run the last
  attempt only on an idle machine.
- green-0-3: exit 0, all steps pass, reviewed tree `1bf46dff67245b867a219647c5524961ab4c4727`.

## Conflicts

- c-148602de1766: locked `config.test.ts` pinned the previous default skip list; resolved `test-wrong` by Egor Morozov
  (delegated policy: direct consequence of AC-1 and the approved plan); amended in lock epoch 2.

## Fix round 1

Changed files: `integrations/specsmd/src/gate/tests/test-scan.ts`, `integrations/specsmd/src/gate/tests/lock.ts`.

- f-9e40de56ce73, f-b5fef4ae318d: `scanTestFile` counts `skip_patterns` on a compact view of the lexed code from which
  whitespace before `.` and `(` and after `.` is removed (blanked comments count as whitespace), so `it.skipIf (x)`,
  `it.skipIf/**/(x)` and `it . skipIf(x)` count as `.skipIf(`. Assertion counts use the unchanged view.
- f-89dbcccab566: `snapshotTestFiles` takes an optional fifth parameter, the previous lock (`createLock` passes it). A file
  absent from a successful runner listing is recorded as `runner` with no names only when the previous epoch did not
  lock it with `names_source` `scan`; otherwise it is recorded from the static scan so the additive check compares names.
- f-d608fb54c989: boolean names introduced by this bolt are renamed with the `is` prefix: the `regex` parameter of `lex`
  is `isRegex`, `allConditional` in `snapshotTestFiles` is `isAllConditional`.
- f-425d5c2abd52: the Green Gate section no longer claims that the green gate was not run.

### Fix round 1 green attempts

- green-1-1: exit 3, coverage step only (5 failures, 2 errors under load 27-30 from worktrees outside the shared gate
  lock); build, typecheck, lint, test and stability passed.
- green-1-2: exit 0 on a quiet machine, run under the shared gate lock (/tmp/claude-1000/gate-test-scan-each.lock).
