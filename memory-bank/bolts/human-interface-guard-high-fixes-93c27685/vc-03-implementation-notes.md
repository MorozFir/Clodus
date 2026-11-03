---
stage: implement
bolt: human-interface-guard-high-fixes-93c27685
created: 2026-11-03T18:35:00Z
---

# Implementation Notes - human-interface

## Summary

Closes the two high findings that `human-interface-guards-93c27685` left open. f-b2cca47e5002: the worker read rule
for `sed` now checks a script under both readings of where a `b`, `t`, `T` or `:` label ends, so a write or run
command hidden behind `}` and a text command is reported. f-4964e6c868b2: `resolveCoordinatorRoot` in a bolt worktree
now returns only the topic worktree of the trusted topic and throws an `AidlcError` otherwise, so the bolt worktree is
never the coordinator root. All 5 locked tests in the two new test files pass, and so do the 14 tests of
`human-interface-guards.test.ts` and every test under `src/run/questions`.

## Files Changed

- [x] `integrations/specsmd/src/hook/worker-read-forms.ts` - `sedScriptProblem` runs one or more readings of the
  script. The first reading starts at offset 0. When a label command's GNU end (blank, `;` or newline only, so a `}`
  right after the label stays in the label) differs from its earliest end (blank, `;`, newline or `}`), the GNU end is
  queued as the start of another reading. The current reading continues from the earliest end. The first problem
  found in any reading is returned. Every command-boundary offset reached is recorded, and a reading stops at an offset
  that is already recorded, so each offset is processed once. A new private `ScriptIndex` class holds two lookup tables
  per script, built lazily in linear time: the next newline, used by the text, comment and `r`/`R` commands, and the
  next GNU label stop. Readings that cross the same tail therefore do not rescan it. `labelEnd` keeps the earliest-end
  reading only. The doc comments of `labelEnd` and `sedScriptProblem` are updated, and the new helpers have bilingual
  comments. `sedReadProblem` is unchanged and gets the fix through `sedScriptProblem`.
- [x] `integrations/specsmd/src/run/questions/worktrees.ts` - `resolveCoordinatorRoot` in a work tree whose
  `worktreeKind` is not `other` (a bolt worktree or one that may be one) throws `AidlcError` with code
  `coordinator-root`. It does this when `resolveTrustedLevel` is `fail-closed`, and the message contains that reason.
  It also does this when the result is `trusted` with `coordinatorRoot` `null`, and the message names the trusted
  source and says that no existing topic worktree is named. A trusted result with a `coordinatorRoot` returns it
  unchanged. The path for a work tree of kind `other` and the early return for an intent that does not exist are
  unchanged. The doc comment and the inline comment are updated.

## Decisions

- **Queued readings instead of recursion (f-b2cca47e5002)**: the alternate reading from a GNU label end goes into a
  FIFO list of starts and is not checked by a recursive call. Recursion would nest once per label and could exhaust
  the stack on a long command line. The first reading is checked fully before any queued one, so a script whose
  earliest-end reading already has a problem reports the same message as before.
- **Visited offsets as the memo (f-b2cca47e5002)**: the scanner has no state except its offset, and the offset
  strictly increases within a reading. The outcome from an offset is therefore fixed, and a reading that reaches a
  recorded offset can stop: that tail was checked without a problem, or its result is still pending in the queue. This
  is how the plan's "memoised by start offset" is implemented.
- **Shared next-stop tables (f-b2cca47e5002)**: without them, a script such as many `b}` labels in a row, or many
  `b}a;` groups, would search the same tail once per label (for the GNU end or the end of a text command). The cost
  would grow with the square of the length.
- **Trusted result without a topic worktree is refused (f-4964e6c868b2)**: this follows the plan's design table. In
  that case `root` is the bolt worktree, which the worker can write, so the function throws and does not fall back.
- **Error code `coordinator-root`**: `AidlcError` with the default exit code. The callers `ask.ts` and `commands.ts`
  are not changed: the error reaches the command exit, which prints the message to stderr and exits non-zero.

## Deviations

None. Changes are limited to the two `owned_paths` files named in the plan.

## Conflicts Raised

None

## Green Gate

- Last green report: not run in this attempt (the orchestrator runs the green gate)
- Attempts in this round: 1

## Dependencies Added

- None

## Developer Notes

- Commands run: `npx vitest run` on the two locked test files and `src/hook/human-interface-guards.test.ts` (19 tests
  passed), `npx vitest run src/run/questions src/hook` (every `src/run/questions` test passed), `npm run typecheck` and
  `npm run lint` (no errors, no warnings). `npm run format:check` was not run: the bolt permission profile does not
  allow it.
- In the wider `src/hook` run, 28 tests fail in `hook-cli.test.ts`, `hook-spawn.test.ts` and
  `bash-rules-autonomy-hook.test.ts`. Their deny messages name this bolt's own permission profile inside temporary
  test repositories. This points to the bolt worker environment of the session leaking into the spawned hook
  processes, not to the two changed files. This was not confirmed against the base commit, and the profile does not
  allow reading the environment. These tests are outside this bolt's test set; rerun them from a clean
  environment.
