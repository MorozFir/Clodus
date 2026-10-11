---
stage: implement
bolt: bash-guard-hardening-arith-substitution-ba4ddd98
created: 2026-10-12T13:20:00Z
---

# Implementation Notes - bash-guard-hardening

## Summary

Arithmetic text (`((`, `$((`, `$[`) is scanned the way bash expands it: every unescaped `$(` and backtick is a
substitution that is inspected, with no single-quote parity. `closeArithmetic` follows bash for the choice between
arithmetic and nested subshells. The read-only role allowlist denies an ambiguous line and sees the commands of
nested subshells. The locked tests pass in the green gate.

## Files Changed

- [x] `integrations/specsmd/src/hook/shell.ts` - `arithmeticSubstitutions` without quote tracking and with an unclosed flag; `closeArithmetic` matching the paren opened last by `((` and requiring an adjacent `)`; field `ambiguous` renamed `isAmbiguous`; base-N constants stripped before the git-word test of arithmetic text; unclosed `$(`/backtick in `scan` pushes the remaining text as a substitution and an open `(` subshell sets `unparsable`; comment on backslash + CR LF corrected
- [x] `integrations/specsmd/src/hook/git-rules.ts` - reads `isAmbiguous`
- [x] `integrations/specsmd/src/hook/bash-rules.ts` - `checkBash` denies an ambiguous line for a read-only role

## Decisions

- **Unclosed substitution**: the remaining text is inspected as a command (instead of only setting `unparsable`) so a git command inside it is judged, as the locked EC-3 tests require.
- **Base-N constants**: tokens `N#digits` are removed from the remainder before the git-word test, not by changing `GIT_WORD`, because `GIT_WORD` also serves the open `${` check.

## Deviations

None from the plan.

## Conflicts Raised

- `c-6c3d92f0ac44` (`arith-substitution-scan#AC-3`): five tests of the previous bolt expected a denial for `gh pr merge` in nested subshells, which no git rule denies. Resolved `test-wrong` by Egor Morozov; the five lines use `git push --force origin main` (lock epoch 2, see `vc-02-test-plan.md`).

## Green Gate

- Last green report: `verification/gates/green-0-1.json`
- Attempts in this round: 1

## Dependencies Added

None.

## Fix round 1

Files: `integrations/specsmd/src/hook/shell.ts` only.

- f-77d2d6523ed0: new helpers `skipBacktick` (backtick pair with backslash escapes) and `closeDoubleQuote` (backslash skips the next character; backtick, `$( )` via `closeParen` and `${ }` via `closeBrace` inside the string are skipped as units before the closing quote). `closeArithmetic` uses them for double quotes and backticks; single quotes stay plain pairs. `closeParen` uses `closeDoubleQuote` instead of its own double-quote loop. `${ }` paren counting outside quotes is unchanged.
- f-c587ffc1702a: `closeBracket` skips backtick pairs through `skipBacktick`; only the backtick form is handled (the `$( )` form is not valid bash).
- f-4d0552e72d0e: `unclosed` of `arithmeticSubstitutions` renamed `hasUnclosed` at all uses.
- Check: `npx vitest run integrations/specsmd/src/hook` passes (36 files, 1033 tests). No dependencies added; no conflicts raised.

## Fix round 2

Files: `integrations/specsmd/src/hook/shell.ts` only.

- f-698502b35b4e: `closeDoubleQuote` skips a legacy `$[ ]` expansion inside a double-quoted string as one unit through `closeBracket`, like backtick, `$( )` and `${ }`. A `"` or `))` inside the expansion no longer ends the string or the arithmetic. An unclosed `$[` makes the function return -1, as for the other forms. Comment of the function updated in both languages.
- No dependencies added; no conflicts raised.
