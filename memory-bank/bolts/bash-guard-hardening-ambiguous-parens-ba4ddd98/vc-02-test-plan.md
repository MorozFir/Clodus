---
stage: test
bolt: bash-guard-hardening-ambiguous-parens-ba4ddd98
created: 2026-10-11T20:10:00Z
---

# Test Plan - bash-guard-hardening

## Summary

One test file, 15 tests, 2 of them property tests (fast-check). All tests call the existing exports `checkGit` against
a real temporary repository on `feature/x`; no stubs were needed. At authoring time 10 tests fail on assertions (the
line is allowed instead of denied) and 5 pass: they are unplanned regression tests, listed below.

## Tests

- `integrations/specsmd/src/hook/guard-hardening-parens.test.ts` - AC-1 (two lines of the criterion), AC-2 (plain
  arithmetic), AC-3 (`((`, `$((`, `$[` with `git`/`gh` words, plus a property), AC-4 (multi-line `${` with `#` line;
  single quote in arithmetic text), EC-1 (adjacent-pair forms, double-quoted form, `bash -c` / `eval` forms), EC-2
  (inspected substitution, identifiers), EC-3 (quoted substitution in `$(( ))`), EC-4 (open `${` at newline with and
  without git words).

## Stubs

none

## Traceability

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "ambiguous-paren-fail-closed#AC-1": { tests: ["integrations/specsmd/src/hook/guard-hardening-parens.test.ts::ambiguous-paren-fail-closed > AC-1 nested subshells written with adjacent opening parentheses are denied"] }
  "ambiguous-paren-fail-closed#AC-2": { manual: "plain arithmetic without git words is allowed by the existing parser, so its tests cannot fail at red; they are unplanned regression tests (example and property) in guard-hardening-parens.test.ts, checked by the green run" }
  "ambiguous-paren-fail-closed#AC-3": { tests: ["integrations/specsmd/src/hook/guard-hardening-parens.test.ts::ambiguous-paren-fail-closed > AC-3 arithmetic text with a git or gh word is denied with the unresolvable rule", "integrations/specsmd/src/hook/guard-hardening-parens.test.ts::ambiguous-paren-fail-closed > AC-3 for any arithmetic construct with a git or gh word the guard denies with the unresolvable rule"] }
  "ambiguous-paren-fail-closed#AC-4": { tests: ["integrations/specsmd/src/hook/guard-hardening-parens.test.ts::ambiguous-paren-fail-closed > AC-4 a hash line inside an unclosed multi-line parameter expansion is denied", "integrations/specsmd/src/hook/guard-hardening-parens.test.ts::ambiguous-paren-fail-closed > AC-4 a single quote inside arithmetic text does not hide a following git command"] }
  "ambiguous-paren-fail-closed#EC-1": { tests: ["integrations/specsmd/src/hook/guard-hardening-parens.test.ts::ambiguous-paren-fail-closed > EC-1 adjacent-pair forms that hold nested subshells or a substitution are denied with the unresolvable rule", "integrations/specsmd/src/hook/guard-hardening-parens.test.ts::ambiguous-paren-fail-closed > EC-1 the double-quoted form is denied with the unresolvable rule", "integrations/specsmd/src/hook/guard-hardening-parens.test.ts::ambiguous-paren-fail-closed > EC-1 the bash -c and eval forms are denied with the unresolvable rule"] }
  "ambiguous-paren-fail-closed#EC-2": { manual: "an inspected substitution inside arithmetic and identifiers with the letters of git already behave as required, so the tests cannot fail at red; they are unplanned regression tests in guard-hardening-parens.test.ts, checked by the green run" }
  "ambiguous-paren-fail-closed#EC-3": { tests: ["integrations/specsmd/src/hook/guard-hardening-parens.test.ts::ambiguous-paren-fail-closed > EC-3 a quoted command substitution inside $(( )) is denied"] }
  "ambiguous-paren-fail-closed#EC-4": { tests: ["integrations/specsmd/src/hook/guard-hardening-parens.test.ts::ambiguous-paren-fail-closed > EC-4 a parameter expansion open at a newline in a text with a git or gh word is denied with the unresolvable rule"] }
properties:
  - { ref: "ambiguous-paren-fail-closed#AC-3", test: "integrations/specsmd/src/hook/guard-hardening-parens.test.ts::ambiguous-paren-fail-closed > AC-3 for any arithmetic construct with a git or gh word the guard denies with the unresolvable rule" }
extensions:
  "f-3cf0e2e88a25": { tests: ["integrations/specsmd/src/hook/guard-hardening-parens-round1.test.ts::guard-hardening-parens-round1 > f-3cf0e2e88a25 a backslash-escaped git word in an adjacent-pair subshell is denied with the unresolvable rule", "integrations/specsmd/src/hook/guard-hardening-parens-round1.test.ts::guard-hardening-parens-round1 > f-3cf0e2e88a25 a quote-split git word in an adjacent-pair subshell is denied with the unresolvable rule"], epoch: 2 }
  "f-9e3dc75dab8f": { tests: ["integrations/specsmd/src/hook/guard-hardening-parens-round1.test.ts::guard-hardening-parens-round1 > f-9e3dc75dab8f a double-quoted fragment of the git word in an adjacent-pair subshell is denied with the unresolvable rule"], epoch: 2 }
  "f-f4e156713374": { tests: ["integrations/specsmd/src/hook/guard-hardening-parens-round1.test.ts::guard-hardening-parens-round1 > f-f4e156713374 an escaped or quote-split git word after an open parameter expansion at a newline is denied with the unresolvable rule"], epoch: 2 }
  "f-a1166eb2878c": { tests: ["integrations/specsmd/src/hook/guard-hardening-parens-round1.test.ts::guard-hardening-parens-round1 > f-a1166eb2878c a double-quoted fragment of the git word after an open parameter expansion at a newline is denied with the unresolvable rule"], epoch: 2 }
  "f-d6714928d5b9": { tests: ["integrations/specsmd/src/hook/guard-hardening-parens-round2.test.ts::guard-hardening-parens-round2 > f-d6714928d5b9 a git or gh word split by a line continuation in an adjacent-pair subshell is denied with the unresolvable rule", "integrations/specsmd/src/hook/guard-hardening-parens-round2.test.ts::guard-hardening-parens-round2 > f-d6714928d5b9 a git word split by a line continuation after an open parameter expansion at a newline is denied with the unresolvable rule"], epoch: 3 }
  "f-1c757bdab298": { tests: ["integrations/specsmd/src/hook/guard-hardening-parens-round3.test.ts::guard-hardening-parens-round3 > f-1c757bdab298 a single-quoted segment with a backtick or an opening substitution does not hide a following git command"], epoch: 4 }
  "f-826dea22c02f": { tests: ["integrations/specsmd/src/hook/guard-hardening-parens-round3.test.ts::guard-hardening-parens-round3 > f-826dea22c02f a backslash pair inside a quoted segment does not alter a following quote-split git word"], epoch: 4 }
  "f-5e4cae576711": { tests: ["integrations/specsmd/src/hook/guard-hardening-parens-round3.test.ts::guard-hardening-parens-round3 > f-5e4cae576711 an inspected git substitution after a single-quoted operand inside arithmetic is judged by the git rules"], epoch: 4 }
```

## Properties

- `ambiguous-paren-fail-closed#AC-3`: for any arithmetic construct (`((`, `$((`, `$[`) whose text holds `git` or `gh`
  as a word, the guard denies with a reason starting `git guard [unresolvable]` -
  `guard-hardening-parens.test.ts::ambiguous-paren-fail-closed > AC-3 for any arithmetic construct with a git or gh word the guard denies with the unresolvable rule`;
  generator: form (4 shapes) x word (`git`, `gh`) x padding x operand.
- `ambiguous-paren-fail-closed#AC-2`: for any arithmetic construct without those words, the decision equals that of the
  line with the construct replaced by a constant -
  `guard-hardening-parens.test.ts::ambiguous-paren-fail-closed > AC-2 for any arithmetic construct without git words the decision equals that of the line without it`;
  generator: 5 line shapes x 5 expressions.

## Manual Criteria

- `ambiguous-paren-fail-closed#AC-2`, `#EC-2`: the required behaviour already holds, so no test can fail at red; the regression tests are unplanned and run in every green round.

## Extensions

Unplanned regression tests (pass before the implementation, shown as `proved`; they guard against over-denial):

- AC-2 plain arithmetic allowed (example test and property test)
- EC-2 inspected `$(git rev-list --count HEAD)` substitution inside `$(( ))` on a feature branch, and identifiers
  `git_count`, `digit`, `ghost`
- EC-4 closed `${ }` and multi-line text without git words stay allowed

Verify-loop extensions (round 1, epoch 2), finding -> tests, file `integrations/specsmd/src/hook/guard-hardening-parens-round1.test.ts`:

- `f-3cf0e2e88a25` (epoch 2): escaped or quote-split git word in an adjacent-pair subshell - `integrations/specsmd/src/hook/guard-hardening-parens-round1.test.ts::guard-hardening-parens-round1 > f-3cf0e2e88a25 a backslash-escaped git word in an adjacent-pair subshell is denied with the unresolvable rule`, `integrations/specsmd/src/hook/guard-hardening-parens-round1.test.ts::guard-hardening-parens-round1 > f-3cf0e2e88a25 a quote-split git word in an adjacent-pair subshell is denied with the unresolvable rule`
- `f-9e3dc75dab8f` (epoch 2): double-quoted fragment of the git word in an adjacent-pair subshell - `integrations/specsmd/src/hook/guard-hardening-parens-round1.test.ts::guard-hardening-parens-round1 > f-9e3dc75dab8f a double-quoted fragment of the git word in an adjacent-pair subshell is denied with the unresolvable rule`
- `f-f4e156713374` (epoch 2): escaped or quote-split git word after an open `${` at a newline - `integrations/specsmd/src/hook/guard-hardening-parens-round1.test.ts::guard-hardening-parens-round1 > f-f4e156713374 an escaped or quote-split git word after an open parameter expansion at a newline is denied with the unresolvable rule`
- `f-a1166eb2878c` (epoch 2): double-quoted fragment of the git word after an open `${` at a newline - `integrations/specsmd/src/hook/guard-hardening-parens-round1.test.ts::guard-hardening-parens-round1 > f-a1166eb2878c a double-quoted fragment of the git word after an open parameter expansion at a newline is denied with the unresolvable rule`

Unplanned regression tests in the same file (pass now, guard against over-denial; not linked to a finding):
`f-3cf0e2e88a25 regression: quotes in arithmetic text without a git word stay allowed`,
`f-f4e156713374 regression: quotes after an open parameter expansion without a git word stay allowed`.

Verify-loop extensions (round 2, epoch 3), finding -> tests, file `integrations/specsmd/src/hook/guard-hardening-parens-round2.test.ts`:

- `f-d6714928d5b9` (epoch 3): git or gh word split by a backslash-newline line continuation, in an adjacent-pair subshell and after an open `${` at a newline - `integrations/specsmd/src/hook/guard-hardening-parens-round2.test.ts::guard-hardening-parens-round2 > f-d6714928d5b9 a git or gh word split by a line continuation in an adjacent-pair subshell is denied with the unresolvable rule`, `integrations/specsmd/src/hook/guard-hardening-parens-round2.test.ts::guard-hardening-parens-round2 > f-d6714928d5b9 a git word split by a line continuation after an open parameter expansion at a newline is denied with the unresolvable rule`

Unplanned regression test in the same file (passes now, guards against over-denial; not linked to a finding):
`f-d6714928d5b9 regression: arithmetic text with a line continuation and no git word stays allowed`.

Verify-loop extensions (round 3, epoch 4), finding -> tests, file `integrations/specsmd/src/hook/guard-hardening-parens-round3.test.ts`:

- `f-1c757bdab298` (epoch 4): single-quoted segment holding a backtick or `$(` hides a following git or gh command - `integrations/specsmd/src/hook/guard-hardening-parens-round3.test.ts::guard-hardening-parens-round3 > f-1c757bdab298 a single-quoted segment with a backtick or an opening substitution does not hide a following git command`
- `f-826dea22c02f` (epoch 4): backslash pair inside a quoted segment alters a following quote-split git word - `integrations/specsmd/src/hook/guard-hardening-parens-round3.test.ts::guard-hardening-parens-round3 > f-826dea22c02f a backslash pair inside a quoted segment does not alter a following quote-split git word`
- `f-5e4cae576711` (epoch 4): inspected git substitution after a single-quoted operand inside `$(( ))` is falsely denied - `integrations/specsmd/src/hook/guard-hardening-parens-round3.test.ts::guard-hardening-parens-round3 > f-5e4cae576711 an inspected git substitution after a single-quoted operand inside arithmetic is judged by the git rules` (planned failing test for a known false denial)

Unplanned regression tests in the same file (not linked to a finding):
`f-1c757bdab298 regression: quotes in arithmetic text without a git word stay allowed`,
`f-1c757bdab298 regression: an inspected git substitution inside arithmetic is judged by the git rules`.
