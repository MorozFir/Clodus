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
