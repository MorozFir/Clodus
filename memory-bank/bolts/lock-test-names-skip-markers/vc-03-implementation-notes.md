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
  callback search. Heads, titles, assertion and skip counts, catch-all counts and literal extraction keep the old views.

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

- Last green report: not run in this phase.
- Attempts in this round: 0

## Dependencies Added

None.

## Developer Notes

Skip patterns remain literal substrings; `it.skipIf (` with a space is not counted.
