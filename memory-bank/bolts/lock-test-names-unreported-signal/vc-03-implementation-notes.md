---
stage: implement
bolt: lock-test-names-unreported-signal
created: 2026-10-11T16:20:00Z
---

# Implementation Notes - lock-test-names

## Summary

The stability step of the green gate now separates locked tests that no rerun reports (`unreported_tests`) from flaky
tests, fails with a message that names them, and the report writer and JSON schema accept the new list. The five
findings carried from bolt lock-test-names-runner-list are fixed in the additive check of the lock, the static
scanner and the list command warnings. The locked tests of the bolt pass.

## Files Changed

- [x] `integrations/specsmd/src/gate/tests/green.ts` - stability step collects the classes of every id per rerun that produced a report; an id is unreported when at least one report exists and all reports classify it `missing`; otherwise flaky when any class is not `passed` or any rerun had no report. Records `stability rerun <n> produced no test report` per missing report, the re-lock/amend problem for unreported ids, `unreported` in the step detail, and writes `unreported_tests` sorted by test. Changed locked tests now carry the `names_source` of their lock entry.
- [x] `integrations/specsmd/src/gate/tests/gate-report.ts` - `unreported_tests` is an allowed key; each entry is validated for `test`, `reason` (`not-in-report`) and `names_source` (`runner|scan`).
- [x] `integrations/specsmd/src/schema/gate-report.schema.json` - optional `unreported_tests` array of objects with the three required properties and `additionalProperties: false`.
- [x] `integrations/specsmd/src/gate/tests/lock.ts` - `snapshotTestFiles` can fill a map of static-scan names per file (not written to the lock); `createLock` passes it to `additiveViolations`; the additive check refuses a changed file whose source went from runner to scan, and does not count a runner-listed name as removed while the static scan of the new content still has it. The go branch is untouched.
- [x] `integrations/specsmd/src/gate/tests/test-scan.ts` - an `.each`/`.for` describe or suite with a non-literal title adds a suite level named by the title expression (up to the first top-level comma, trimmed); `unresolved_titles` is counted as before.
- [x] `integrations/specsmd/src/gate/tests/list-tests.ts` - the list failure reason (output tail and error messages) is joined on one line.

`types.ts` (`UnreportedTest`, `GateReport.unreported_tests`) was changed by the test author as the stub and is unchanged here. `commands-gates.ts` needed no change: the single-line messages from `list-tests.ts` give one `warning: ` line each.

## Decisions

- **Classification via per-id class sets**: the stability step keeps the set of classes per id over the reruns with a report instead of a flaky set updated per run; this makes "unreported" (all reports say `missing`) and "flaky" mutually exclusive by construction.
- **Scan names kept outside the lock**: the skip-aware check uses a map built during the snapshot, so the lock file format is unchanged.
- **Line breaks collapsed at the source**: `list-tests.ts` normalizes breaks in the reason, so both the JSON `warnings` array and the text output are single-line without special handling in the CLI.
- **Suite level only for each-calls**: non-literal titles of plain `describe`/`suite` calls keep their previous behavior; the plan limits the change to `.each`.

## Deviations

None. `commands-gates.ts` was listed as "only if needed" and was not needed.

## Conflicts Raised

None.

## Green Gate

- Last green report: not run by this phase (the orchestrator runs it).
- Attempts in this round: 0

## Dependencies Added

None.

## Developer Notes

- Checks run: the five new test files (15 tests), the existing tests of the touched files (green, green-diff, gate-report, schema, lock, lock-names, test-scan, test-scan-each, list-tests, lock-command-names), `npm run typecheck`, `npm run lint`, `npm run build` in `integrations/specsmd`.

## Round 1 fixes

Files changed:

- `integrations/specsmd/src/gate/tests/test-scan.ts` - the call head is matched separately from its modifier chain; the chain accepts `skipIf(<expr>)` / `runIf(<expr>)` with a balanced condition for `it`, `test`, `describe` and `suite`. Nodes and tests carry a conditional flag (own call or any enclosing suite). New export `conditionalTestNames(file, content)` returns the conditionally skipped names (empty for Go); `scanTestFile` output is unchanged in shape. The callback of a suite is searched only inside the arguments of the same call (no borrowing of a later block). The title expression of an each-suite with a non-literal title is taken from the comment-free text and its whitespace runs are collapsed to one space.
- `integrations/specsmd/src/gate/tests/lock.ts` - `snapshotTestFiles` fills a map of conditionally skipped names (not written to the lock; lock format unchanged); in the additive check, for runner->runner on a changed file a previous name missing from the new runner list is exempt only when that map holds it, every other omission is "test removed". The go branch is untouched.
- `integrations/specsmd/src/gate/tests/green.ts` - local (non-exported) `isReported(id, report)` is true when the report has an entry for the id in any status; `classify.ts` is unchanged. A rerun class is recorded as absent only when the classification is `missing` and the report has no entry for the id; skipped, pending, todo and unfinished entries stay non-passed (flaky) and are not unreported. The unreported problem text escapes control characters and line separators of each id (`\n`, `\u0085`), so it is one line and still names the ids.
- `integrations/specsmd/src/gate/tests/list-tests.ts` - warning text removes ANSI escape sequences (CSI, OSC, two-character) and turns runs of C0, DEL, C1, U+2028 and U+2029 into a single space; the result is one line.

Decisions: presence is read from the report entries (not from the class alone); the exemption map is separate from the lock entries; no dependency added; no conflict raised.

Checks: the new and existing tests of the touched files pass (run one file at a time); `npm run typecheck`, `npm run lint`, `npm run build` clean. The green gate was not run.
