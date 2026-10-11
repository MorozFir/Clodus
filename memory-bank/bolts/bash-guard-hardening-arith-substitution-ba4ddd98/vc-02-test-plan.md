---
stage: test
bolt: bash-guard-hardening-arith-substitution-ba4ddd98
created: 2026-10-12T13:00:00Z
---

# Test Plan - bash-guard-hardening

## Summary

One new test file, `guard-hardening-arith.test.ts`, with 36 tests (explicit static `it()` names, grouped in one
`describe` per criterion): 24 planned tests that fail against the current code (assertion failures only, no build
or runtime errors), 12 unplanned regression tests that already pass at red, and 2 property tests. Decisions come
from `checkGit` (real temporary repository on `feature/x`) and `checkBash` (read-only role in the verifying phase);
parse results come from `parseCommandLine`, reading the renamed field `isAmbiguous` (never `ambiguous`). Four tests
of the previous bolt are updated (see Updated Tests). No stub files are needed.

## Tests

- `integrations/specsmd/src/hook/guard-hardening-arith.test.ts` - AC-1..AC-6, EC-1..EC-6 of `arith-substitution-scan`.
- `integrations/specsmd/src/hook/guard-hardening-parens.test.ts`, `guard-hardening-parens-round1.test.ts`,
  `guard-hardening-parens-round2.test.ts`, `guard-hardening-parens-round3.test.ts` - updated expectations only.

## Stubs

none

## Traceability

The gates read exactly one fenced block with the info string `yaml aidlc-traceability` from this file.

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "arith-substitution-scan#AC-1": { tests: ["integrations/specsmd/src/hook/guard-hardening-arith.test.ts::arith-substitution-scan AC-1 > AC-1 the nested subshells with a quote and an opening substitution in a quoted segment are denied by the push rule", "integrations/specsmd/src/hook/guard-hardening-arith.test.ts::arith-substitution-scan AC-1 > AC-1 the commands of that line are scanned and the line is not ambiguous"] }
  "arith-substitution-scan#AC-2": { tests: ["integrations/specsmd/src/hook/guard-hardening-arith.test.ts::arith-substitution-scan AC-2 > AC-2 a double-quoted single quote before a substitution does not hide the git command of the substitution", "integrations/specsmd/src/hook/guard-hardening-arith.test.ts::arith-substitution-scan AC-2 > AC-2 a single-quoted backslash before a substitution does not hide the git command of the substitution", "integrations/specsmd/src/hook/guard-hardening-arith.test.ts::arith-substitution-scan AC-2 > AC-2 a quoted opening substitution is a substitution whose git command is inspected", "integrations/specsmd/src/hook/guard-hardening-arith.test.ts::arith-substitution-scan AC-2 > AC-2 a quoted backtick is a substitution whose git command is inspected", "integrations/specsmd/src/hook/guard-hardening-arith.test.ts::arith-substitution-scan AC-2 > AC-2 a substitution that a quote pair encloses is judged by the git rules, a harmless one is allowed", "integrations/specsmd/src/hook/guard-hardening-arith.test.ts::arith-substitution-scan properties > AC-2 for any quote characters before a substitution in arithmetic text the substitution is inspected"] }
  "arith-substitution-scan#AC-3": { tests: ["integrations/specsmd/src/hook/guard-hardening-arith.test.ts::arith-substitution-scan AC-3 > AC-3 nested subshells written with adjacent opening parentheses are scanned as commands", "integrations/specsmd/src/hook/guard-hardening-arith.test.ts::arith-substitution-scan AC-3 > AC-3 nested subshells with a git command are judged by the git rules, not denied as ambiguous"] }
  "arith-substitution-scan#AC-4": { tests: ["integrations/specsmd/src/hook/guard-hardening-arith.test.ts::arith-substitution-scan AC-4 > AC-4 a read-only role is denied a command inside adjacent-paren subshells that is off the allowlist", "integrations/specsmd/src/hook/guard-hardening-arith.test.ts::arith-substitution-scan AC-4 > AC-4 a read-only role has the git command inside adjacent-paren subshells checked by the allowlist", "integrations/specsmd/src/hook/guard-hardening-arith.test.ts::arith-substitution-scan AC-4 > AC-4 a read-only role may run allowlisted commands inside adjacent-paren subshells"] }
  "arith-substitution-scan#AC-5": { tests: ["integrations/specsmd/src/hook/guard-hardening-arith.test.ts::arith-substitution-scan AC-5 > AC-5 base-N constants whose digits spell gh or git are not git words", "integrations/specsmd/src/hook/guard-hardening-arith.test.ts::arith-substitution-scan properties > AC-5 for any arithmetic construct without a git word or a git substitution the decision equals that of the line without it"] }
  "arith-substitution-scan#AC-6": { tests: ["integrations/specsmd/src/hook/guard-hardening-arith.test.ts::arith-substitution-scan AC-6 > AC-6 parseCommandLine reports isAmbiguous for arithmetic text and an open expansion with a git word"] }
  "arith-substitution-scan#EC-1": { tests: ["integrations/specsmd/src/hook/guard-hardening-arith.test.ts::arith-substitution-scan EC-1 > EC-1 a substitution whose span holds a double-quoted single quote does not hide a following double-quoted substitution", "integrations/specsmd/src/hook/guard-hardening-arith.test.ts::arith-substitution-scan EC-1 > EC-1 a single-quoted backslash followed by a double-quoted substitution is inspected"] }
  "arith-substitution-scan#EC-2": { tests: ["integrations/specsmd/src/hook/guard-hardening-arith.test.ts::arith-substitution-scan EC-2 > EC-2 a git substitution after a substitution with a double-quoted single quote is judged by the git rules", "integrations/specsmd/src/hook/guard-hardening-arith.test.ts::arith-substitution-scan EC-2 > EC-2 the same shape with a denied git command is denied by the git rules"] }
  "arith-substitution-scan#EC-3": { tests: ["integrations/specsmd/src/hook/guard-hardening-arith.test.ts::arith-substitution-scan EC-3 > EC-3 an unclosed substitution in arithmetic text makes the line unparsable", "integrations/specsmd/src/hook/guard-hardening-arith.test.ts::arith-substitution-scan EC-3 > EC-3 an unclosed substitution in arithmetic text is denied when a git word follows"] }
  "arith-substitution-scan#EC-4": { manual: "every automated test of this criterion already passes against the current code (unplanned regression tests, listed in the Manual Criteria section); no test fails at red, so the criterion has no planned test" }
  "arith-substitution-scan#EC-5": { tests: ["integrations/specsmd/src/hook/guard-hardening-arith.test.ts::arith-substitution-scan EC-5 > EC-5 a read-only role is denied an off-allowlist command of adjacent-paren subshells inside bash -c"] }
  "arith-substitution-scan#EC-6": { tests: ["integrations/specsmd/src/hook/guard-hardening-arith.test.ts::arith-substitution-scan EC-6 > EC-6 text after a closed arithmetic construct is judged by the git rules"] }
properties:
  - { ref: "arith-substitution-scan#AC-2", test: "integrations/specsmd/src/hook/guard-hardening-arith.test.ts::arith-substitution-scan properties > AC-2 for any quote characters before a substitution in arithmetic text the substitution is inspected" }
  - { ref: "arith-substitution-scan#AC-5", test: "integrations/specsmd/src/hook/guard-hardening-arith.test.ts::arith-substitution-scan properties > AC-5 for any arithmetic construct without a git word or a git substitution the decision equals that of the line without it" }
extensions: {}
```

## Properties

- `arith-substitution-scan#AC-2`: quote characters before a substitution do not change whether it is inspected - `integrations/specsmd/src/hook/guard-hardening-arith.test.ts::arith-substitution-scan properties > AC-2 for any quote characters before a substitution in arithmetic text the substitution is inspected`; generator: form (`$(( ))`, `(( ))`, `$[ ]`, assignment) x quote prefix x `$( )` or backtick substitution of a forced push
- `arith-substitution-scan#AC-5`: the decision for a construct without a git word equals that of the line without it, base-N constants included - `integrations/specsmd/src/hook/guard-hardening-arith.test.ts::arith-substitution-scan properties > AC-5 for any arithmetic construct without a git word or a git substitution the decision equals that of the line without it`; generator: form x expression from plain operands and base-N constants

## Manual Criteria

- `arith-substitution-scan#EC-4`: both of its tests (`$((echo a) | cat)` read as a substitution with commands, and
  `$(( (1) + (2) ))` / `(( (a) + (b) ))` staying arithmetic) already pass at red because the current `closeArithmetic`
  gives the same classification for these shapes; they are kept as unplanned regression tests; checked at CP-B.
- `arith-substitution-scan#AC-6` (comment wording): the comment about a backslash followed by CR LF no longer calling
  it a shell line continuation is not testable; checked at CP-C by reading the comment in `shell.ts`. The field rename
  is covered by the listed test.

Unplanned regression tests (pass at red, kept to pin behavior that must not change):

- `integrations/specsmd/src/hook/guard-hardening-arith.test.ts::arith-substitution-scan AC-2 > AC-2 a git word left in the text outside any substitution is still denied with the unresolvable rule`
- `integrations/specsmd/src/hook/guard-hardening-arith.test.ts::arith-substitution-scan AC-2 > AC-2 the substitutions of arithmetic text are parsed whatever quote characters precede them`
- `integrations/specsmd/src/hook/guard-hardening-arith.test.ts::arith-substitution-scan EC-1 > EC-1 the inspected command text equals the text of the substitution`
- `integrations/specsmd/src/hook/guard-hardening-arith.test.ts::arith-substitution-scan AC-3 > AC-3 the parenthesis opened last by the double opening closes adjacent only for arithmetic`
- `integrations/specsmd/src/hook/guard-hardening-arith.test.ts::arith-substitution-scan EC-4 > EC-4 a substitution that starts with a subshell is scanned as commands`
- `integrations/specsmd/src/hook/guard-hardening-arith.test.ts::arith-substitution-scan EC-4 > EC-4 arithmetic with parenthesised operands stays arithmetic and a git word in it is unresolvable`
- `integrations/specsmd/src/hook/guard-hardening-arith.test.ts::arith-substitution-scan EC-5 > EC-5 a read-only role is denied a line whose parse is ambiguous`
- `integrations/specsmd/src/hook/guard-hardening-arith.test.ts::arith-substitution-scan EC-5 > EC-5 plain arithmetic stays allowed for a read-only role`
- `integrations/specsmd/src/hook/guard-hardening-arith.test.ts::arith-substitution-scan AC-5 > AC-5 plain arithmetic is allowed`
- `integrations/specsmd/src/hook/guard-hardening-arith.test.ts::arith-substitution-scan AC-5 > AC-5 base-N constants leave the parsed line unambiguous`
- `integrations/specsmd/src/hook/guard-hardening-arith.test.ts::arith-substitution-scan EC-6 > EC-6 a base-N constant next to a plain git word is still unresolvable`
- `integrations/specsmd/src/hook/guard-hardening-arith.test.ts::arith-substitution-scan AC-6 > AC-6 the field is absent, not false, when the parse is unambiguous`

## Updated Tests

Existing tests that encoded the old classification (arithmetic text swallowing `((a) && (b))`) are loosened from the rule
name `unresolvable` to any git guard denial, or split; every line is still denied. No test reads the old field name
`ambiguous`, so none changed for the rename.

- `guard-hardening-parens.test.ts` AC-4 "a single quote inside arithmetic text does not hide a following git command":
  `echo $(( '$(git push ...)' ))` is now a substitution that bash runs and whose command is inspected, so it is denied by
  a git rule (any); the bare git word lines `' git '` and `'gh'` keep rule `unresolvable` (split into a second assertion).
- `guard-hardening-parens.test.ts` EC-1 (three tests: adjacent-pair forms, double-quoted form, bash -c and eval forms,
  renamed without "with the unresolvable rule"): `((cd sub) && (push))` and `(( echo a ) ; push ; ( echo b ))` are nested
  subshells in bash, scanned and denied by a git rule (any). The line `echo "$(( (cd sub) && (push) ))"` stays arithmetic
  and keeps rule `unresolvable`.
- `guard-hardening-parens-round1.test.ts` (three tests on escaped, quote-split and double-quoted `git` words in
  `((cd sub) && (...))`): nested subshells, denied by a git rule (any). The `${` tests are unchanged.
- `guard-hardening-parens-round2.test.ts` (line continuation inside `((cd sub) && (...))`): nested subshells, denied by a
  git rule (any). The `${` test is unchanged.
- `guard-hardening-parens-round3.test.ts` (two tests, quoted backtick / `$(` / backslash pair in `((cd sub) && (...))`):
  nested subshells, denied by a git rule (any). The `$(( '1' + ... ))` regression tests are unchanged.

## Extensions

none (stage 2)

## Amendments (lock epoch 2)

Conflict c-6c3d92f0ac44 (ref `arith-substitution-scan#AC-3`) resolved `test-wrong` by Egor Morozov. Five existing tests of
the previous bolt used `gh pr merge` as the hidden command inside `((cd sub) && (...))`. With the bash-exact
classification (AC-3) the line is nested subshells whose commands are scanned, and no git rule denies `gh pr merge`, so
the old expectation (denial) held only because the line was treated as ambiguous arithmetic. The command in the five
lines was replaced by `git push --force origin main` with the same obfuscation of the word (`g\it`, `"g"it`,
`g\<newline>it`, `g""it`, quoted backtick/`$(` segments); the expectation is still a denial.

- `guard-hardening-parens-round1.test.ts`: lines with `g\it` and `"g"it`
- `guard-hardening-parens-round2.test.ts`: line with `g\<newline>it`
- `guard-hardening-parens-round3.test.ts`: the two lines with quoted backtick / `$(` segments and the `g""it` line
