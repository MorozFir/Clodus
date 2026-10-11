---
stage: implement
bolt: bash-guard-hardening-ambiguous-parens-ba4ddd98
created: 2026-10-11T20:40:00Z
---

# Implementation Notes - bash-guard-hardening

## Summary

The parser now reports when arithmetic text or a `${` left open at a newline holds `git` or `gh` as a word, and the git
rules deny such a line with rule `unresolvable` before looking for invocations. Plain arithmetic, inspected command
substitutions and identifiers that merely contain the letters of the names keep their previous decisions. All 973 tests
under `integrations/specsmd/src/hook` pass, typecheck and lint report nothing.

## Files Changed

- [x] `integrations/specsmd/src/hook/shell.ts` - the arithmetic scanner returns the command substitutions and the
  remaining arithmetic text; `scan` sets an `ambiguous` flag when that remainder (for `$(( ))`, `(( ))` at command
  position, `$[ ]` and the double-quoted `$(( ))`) holds a `git` or `gh` word, or when a `${` is open at a newline in a
  text with such a word; the flag is propagated through nested substitutions, wrapper unwraps and orphan substitutions
  into the optional field `ambiguous` of `ParsedCommandLine`, present only when true.
- [x] `integrations/specsmd/src/hook/git-rules.ts` - `checkGit` returns an `unresolvable` denial when the parse result is
  ambiguous, before the invocation search, so the denial applies whether or not an invocation was found.

## Decisions

- **Refuse instead of parse**: no new heuristics for adjacent parentheses; the line is denied when the hidden text could
  hold a git command.
- **Word match**: `git` or `gh` delimited by characters outside letters, digits and underscore, so `git_count`, `digit`,
  `ghost`, `gitx` do not match.
- **Whole text at a newline**: for an open `${` the word test runs on the whole command text, as the lines after the
  newline are the ones whose meaning is undecided.
- **Single-quoted text in arithmetic**: it is no longer skipped; the quoted text goes to the remainder as a whole and is
  also scanned for substitutions.

## Deviations

The plan design said the remainder excludes the returned substitutions. For single-quoted text the quoted segment is
added to the remainder in full, including a substitution inside it, because the locked test
`AC-4 a single quote inside arithmetic text does not hide a following git command` expects rule `unresolvable` for
`echo $(( '$(git push --force origin main)' ))` followed by `git status`; the substitution is still inspected too.

## Conflicts Raised

None

## Green Gate

- Last green report: not produced in this phase
- Attempts in this round: 1

## Dependencies Added

None

## Developer Notes

A git word inside quoted arithmetic text is denied even when it is plain data, by design of the fail-closed rule.

## Fix round 1

- `integrations/specsmd/src/hook/shell.ts`: added helper `hasGitWord`, which removes `'`, `"` and `\` characters from the
  text and then applies the `GIT_WORD` test. Both the arithmetic remainder check and the open-`${` newline check now call
  it instead of `GIT_WORD.test`.
- Reason: the shell reads `g"i"t` and `g\it` as `git`; the word test now runs on the text as the shell sees it
  (decision of the human).
- No new parsing heuristics; base-N constant and field naming findings are outside this fix.
- Dependencies added: none. Conflicts raised: none.
- `arithmeticSubstitutions` in the same file: a single-quoted segment was added to the remainder in full and then its
  characters were added again by the generic path, so `'gh'` became `ghgh` after quote removal. A local `quotedEnd`
  index now stops the repeated addition; the characters are still scanned for substitutions.

## Fix round 2

- `integrations/specsmd/src/hook/shell.ts`: `hasGitWord` now deletes backslash-newline pairs (shell line continuation,
  also with a carriage return) before removing quotes and backslashes, so `g\<newline>it` counts as `git`. The doc
  comment of the helper was updated in both languages.
- Reason: finding f-d6714928d5b9; the shell joins a continued line before reading the word.
- No other file changed. Dependencies added: none. Conflicts raised: none.
