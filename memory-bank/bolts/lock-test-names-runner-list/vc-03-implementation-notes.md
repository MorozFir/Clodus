---
stage: implement
bolt: lock-test-names-runner-list
created: 2026-10-10T00:20:00Z
---

# Implementation Notes - lock-test-names

## Summary

`aidlc-gate lock` now takes test names from the runner list command (`commands.list`) when it is configured, and falls
back per file to the static scanner, which keeps `.each` levels and counts titles it cannot resolve. The lock records
`names_source` and `unresolved_titles` per file; the additive check compares names only between locks of the same name
source and skips names of files whose sha256 is unchanged. All 53 tests of the bolt pass (44 planned tests and 9
extension tests of lock epoch 10 for the round 1 findings), and the full suite passes (green-1-1).

## Files Changed

- [x] `integrations/specsmd/src/gate/tests/list-tests.ts` - new: runs `commands.list` once, parses the vitest list JSON into sorted unique names per repository-relative POSIX path, drops files outside the repository, never throws (returns a reason on failure).
- [x] `integrations/specsmd/src/gate/tests/test-scan.ts` - static scan keeps `.each` / `.for` levels and reports `unresolved_titles`; names are sorted.
- [x] `integrations/specsmd/src/gate/tests/lock.ts` - lock creation merges runner names (files inside `test_globs` only) with scan fallback per file, writes `names_source` and `unresolved_titles`, reads old locks as `scan` / 0, additive check by name source, `source_transitions` and `unchanged_name_changes` in amendment entries, lock validation of the new fields.
- [x] `integrations/specsmd/src/gate/tests/types.ts` - `list` in `COMMAND_NAMES`, `NamesSource`, new optional `LockedFile` and `LockAmendment` fields.
- [x] `integrations/specsmd/src/gate/tests/config.ts` - `list` is optional in profile commands (absent equals `null`) and is skipped when checking tool availability for commands that are not configured.
- [x] `integrations/specsmd/src/gate/loop/commands-gates.ts` - `runLock` passes the command timeout and a warning collector, adds `warnings` and `names_sources` to the result and prints each warning as a `warning:` line.
- [x] `integrations/specsmd/src/schema/test-lock.schema.json` - `names_source`, `unresolved_titles`, `source_transitions`, `unchanged_name_changes`.
- [x] `integrations/specsmd/src/schema/verification-config.schema.json` - `list` command key.
- [x] `memory-bank/verification.yaml` - `list` for the ts profile (`npx vitest list --json={out}`), `list: null` for the go profile.
- [x] `memory-bank/intents/gate-test-scan-each/requirements.md`, `memory-bank/bolts/lock-test-names-runner-list/bolt.md` - FR-5 and owned paths updated for the approved changes.

## Decisions

- **List parsing and path confinement**: each list entry needs string `name` and `file`; paths are resolved against the repository root and entries outside it are dropped, so a list cannot name files elsewhere. Invalid JSON or shape is a failed list, not an exception.
- **Fallback is per file**: a file in `test_globs` that the runner did not list is scanned; any list failure (not configured, non-zero exit, timeout, no output, unsupported report format, invalid output) writes the lock from the scan and adds a warning with the reason.
- **Optional list in tool preflight**: `list` is not required to be installed; a missing list tool results in the scan fallback instead of a configuration error.
- **Unchanged-hash rule (approved)**: names of a file with the same sha256 in both epochs are not compared, whatever the source; they are listed in `unchanged_name_changes` of the amendment entry and in a warning. Assertion-count and skip-marker checks still apply to every file.
- **Source transitions**: a change of `names_source` on a changed file skips the name comparison and is recorded in `source_transitions`; assertion and skip checks stay active.
- **Deterministic output**: names are sorted and de-duplicated, so the `files` section is byte-identical for an unchanged tree.
- **Schema edits are minimal**: existing schema files are not reformatted; they were not prettier-clean before the change.

## Deviations

- `types.ts` and `list-tests.ts` are outside the owned paths of `bolt.md` (as recorded in the plan).
- Approved: lock epoch 2 amended expectations for sorted names (`test-scan.test.ts`, `lock.test.ts`); unchanged-hash rule added (see `vc-01-plan.md`, Approved Deviations). The unchanged-hash additive rule: names of a file with the same sha256 in both epochs are not compared; they are listed in `unchanged_name_changes`.
- `integrations/specsmd/src/gate/tests/select.ts` changed outside the owned paths (approved by Egor Morozov, conflict c-889e84e26de8) because green-0-1 stability reported a locked id with ' > ' in its title as flaky. For vitest ids `selectionFor` splits the name on ' > ', escapes each part and joins the parts with `(?: | > )`; Go selection is unchanged.

## Conflicts Raised

Conflicts resolved by a human and recorded in `vc-01-plan.md` and `vc-02-test-plan.md`: c-cce965a777ba, c-27348fa76146, c-2965e13733d9, c-07220bcadf36, c-889e84e26de8 (select.ts, see Deviations).

## Green Gate

- Last green report: `verification/gates/green-1-1.json` (round 1, exit 0, lock epoch 10, reviewed tree `a1d1097e52872cfefb48b15c21da5e610283f324`, changed-line coverage 0.9664)
- Previous pass before the round 1 fixes: `verification/gates/green-0-3.json` (exit 0, lock epoch 9, reviewed tree `af1ea2b93834cc702c0d78aac6a765574433be91`)
- Attempts in this round: 3 (counter restarted after each resume)
- Before the pass: conflict c-b3ddab751f7f (approved by Egor Morozov) set `list: null` in `LEAN_OVERRIDE` of `test/e2e/harness.ts`, so lean e2e scenarios do not run the list command on every lock.

## Dependencies Added

None.

## Developer Notes

- `src/gate/loop/lock-command-names.test.ts` (case "null, failing and timed-out list commands ..."): before lock epoch 5 it set `timeouts.command_ms` to 300 ms before the red gate, so the red test command could exceed the timeout under load. Since epoch 5 (conflict c-07220bcadf36) the timeout is set after `redPassed` and limits only the list command at lock.
- `prettier --check` reports the four schema JSON files as unformatted at the base commit as well.

- Scanner ignores member calls (identifier preceded by `.` or `?.`, whitespace ignored) in `test-scan.ts` (conflict c-68ffee7eea30); phantom names were found in `select.test.ts` and `src/shared/glob.test.ts`.

## Green Attempt Evidence

The attempt counter of `aidlc-gate green` restarts after `resume`, and the gate overwrites
`verification/gates/green-0-<n>.json`. Copies of earlier reports and gate results (taken 2026-10-10T16:18Z) are kept
outside the work tree in the session scratch directory
`/tmp/claude-1000/-home-morozfir-orca-workspaces-Clodus-fix-gate-test-scan-each-construction-lock-test-names-runner-list-gate-test-scan-each/b09a603e-f68c-4bfb-a717-fa47f7ae9288/scratchpad/green-evidence/`:

- `result-green-attempt1-pre-resume.json`: stability fail, flaky id with a literal ` > ` in its title (select.ts defect).
- `result-green-attempt2-pre-resume.json`, `green-0-2.json`: stability fail, phantom ids from `RegExp(...).test("...")`.
- `result-green-attempt3-pre-resume.json`, `green-0-3.json`: test step fail, 13 subprocess-heavy tests at load 41.7.
- `result-green-attempt1-after-resume1.json`, `green-0-1.json`: test step fail, `test/e2e/oscillation.test.ts` at load 29.

## Round 1 fixes

- Files changed: `integrations/specsmd/src/gate/tests/test-scan.ts`, `integrations/specsmd/src/gate/tests/list-tests.ts`.
- test-scan: the call pattern also accepts a backtick after `.each` / `.for`; the table is skipped up to the closing backtick and the title is read from the second call, so tagged tables follow the same title and suite-level rules as the call form. A backtick after a call without `.each` / `.for` is ignored.
- test-scan: an each-call whose title is not a string literal (identifier, call expression) now increments `unresolved_titles`; calls that are not each-calls are unchanged.
- list-tests: a helper appends the trimmed `outputTail` of the step to the failure reason for non-zero exit status, a missing output file and a null exit status (the last case has its own wording). An empty tail leaves the reason unchanged.
- No new dependencies; no deviation from the plan.
