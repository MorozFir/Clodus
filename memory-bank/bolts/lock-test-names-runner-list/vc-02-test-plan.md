---
stage: test
bolt: lock-test-names-runner-list
created: 2026-10-09T21:30:00Z
---

# Test Plan - lock-test-names

## Summary

44 tests in 4 new test files (41 at epoch 1, 1 added at epoch 2, 1 added at epoch 6, 1 added at epoch 8) (plus one updated expectation in `test-scan.test.ts`), 2 property tests, no manual
criteria. Unit tests (`list-tests.test.ts`, `test-scan-each.test.ts`) cover the list parser, the list command wrapper
and the static scanner; `lock-names.test.ts` covers `createLock` / `snapshotTestFiles` with a fixture list command
(`testdata/lock-test-names/fake-list.mjs`), one real `vitest list` against a parametrised fixture compared with a
`vitest run --reporter=json` of the same file, the lock validator and the name-source aware additive check;
`lock-command-names.test.ts` drives `aidlc-gate lock`, `green`, `complete-check` and `conflict` through the loop
project fixture. Stubs raise `NotImplementedError` (class defined in `list-tests.ts`).

## Tests

- `integrations/specsmd/src/gate/tests/list-tests.test.ts` - `parseVitestList` and `listTestNames` (shape, relative and absolute paths, outside root, dedup, timeout, null, failing, unreadable output, format) - runner-listed-lock-names AC-2, EC-1, EC-2; lock-names-source-fallback AC-1
- `integrations/specsmd/src/gate/tests/test-scan-each.test.ts` - static scan of `.each` / `.for`, unresolved titles, sorted names - lock-names-source-fallback AC-2, AC-3; runner-listed-lock-names AC-4
- `integrations/specsmd/src/gate/tests/lock-names.test.ts` - runner names, listing without execution, planned ids, determinism, fallback per file, helper files, reader defaults, validator, additive check by source - all three stories
- `integrations/specsmd/src/gate/loop/lock-command-names.test.ts` - lock command fallback with warnings, name source counts, old locks read by green, complete-check and conflict - lock-names-source-fallback AC-1, AC-4; runner-listed-lock-names AC-2
- `integrations/specsmd/testdata/lock-test-names/` - fixtures: `parametrised.test.ts` and `vitest.config.mjs` for the real runner, `fake-list.mjs` as the list command
- `integrations/specsmd/src/gate/tests/test-scan.test.ts` - existing expectation of an empty file extended with `unresolved_titles: 0` (new field of `TestFileScan`)

## Stubs

- `integrations/specsmd/src/gate/tests/list-tests.ts` - `NotImplementedError`, `ListOutcome`, `parseVitestList`, `listTestNames`; raise the sentinel
- `integrations/specsmd/src/gate/tests/types.ts` - `NamesSource`, optional `names_source` / `unresolved_titles` of `LockedFile`, `source_transitions` of `LockAmendment`, `list` accepted by the configuration (`COMMAND_NAMES`), optional `commands.list` of `ProfileConfig`
- `integrations/specsmd/src/gate/tests/lock.ts` - `CreateLockOptions.timeoutMs` / `onWarning`, third parameter of `snapshotTestFiles`, `namesSourceOf` and `unresolvedTitlesOf` raise the sentinel
- `integrations/specsmd/src/gate/tests/test-scan.ts` - `TestFileScan.unresolved_titles` (zero value)

## Traceability

The gates read exactly one fenced block with the info string `yaml aidlc-traceability` from this file, so keep a
single block and keep its keys unchanged. Test ids are `<file>::<full test name>`: the vitest full name joins the
describe and test titles with ` > `; Go uses `TestName/subtest`.

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "runner-listed-lock-names#AC-1":
    tests:
      - "integrations/specsmd/src/gate/tests/lock-names.test.ts::createLock names > runner names of a parametrised fixture equal the names of a vitest json run"
  "runner-listed-lock-names#AC-2":
    tests:
      - "integrations/specsmd/src/gate/tests/lock-names.test.ts::createLock names > list command runs once as an argument array and marks every listed file as runner"
      - "integrations/specsmd/src/gate/tests/list-tests.test.ts::listTestNames > runs the list command once as an argument array and returns the names per file"
      - "integrations/specsmd/src/gate/tests/list-tests.test.ts::listTestNames > stops a command that exceeds the timeout and reports it"
      - "integrations/specsmd/src/gate/tests/lock-names.test.ts::createLock names > listing does not execute test bodies"
      - "integrations/specsmd/src/gate/loop/lock-command-names.test.ts::lock command name sources > records runner names once and reports the name sources without warnings"
  "runner-listed-lock-names#AC-3":
    tests:
      - "integrations/specsmd/src/gate/tests/lock-names.test.ts::createLock names > every accepted planned id of the red report is in the lock"
      - "integrations/specsmd/src/gate/tests/select.test.ts::selectionFor > matches a title that contains the vitest separator"
  "runner-listed-lock-names#AC-4":
    tests:
      - "integrations/specsmd/src/gate/tests/lock-names.test.ts::createLock names > two locks of an unchanged tree have byte-identical files sections"
      - "integrations/specsmd/src/gate/tests/test-scan-each.test.ts::static scan of each-calls > returns names sorted and without duplicates"
      - "integrations/specsmd/src/gate/tests/list-tests.test.ts::parseVitestList > groups names by repository-relative POSIX path for absolute and relative files"
      - "integrations/specsmd/src/gate/tests/lock-names.test.ts::snapshotTestFiles properties > sorts the listed names regardless of the listing order"
  "runner-listed-lock-names#EC-1":
    tests:
      - "integrations/specsmd/src/gate/tests/list-tests.test.ts::parseVitestList > drops files outside the root"
      - "integrations/specsmd/src/gate/tests/list-tests.test.ts::listTestNames > drops listed files outside the working directory"
      - "integrations/specsmd/src/gate/tests/lock-names.test.ts::createLock names > ignores listed files outside test_globs"
  "runner-listed-lock-names#EC-2":
    tests:
      - "integrations/specsmd/src/gate/tests/list-tests.test.ts::parseVitestList > deduplicates repeated names"
      - "integrations/specsmd/src/gate/tests/lock-names.test.ts::createLock names > records two tests with the same full name once"
      - "integrations/specsmd/src/gate/tests/lock-names.test.ts::snapshotTestFiles properties > records the sorted set of the listed names of a file"
  "lock-names-source-fallback#AC-1":
    tests:
      - "integrations/specsmd/src/gate/loop/lock-command-names.test.ts::lock command name sources > null, failing and timed-out list commands write the lock with scan names and a warning"
      - "integrations/specsmd/src/gate/loop/lock-command-names.test.ts::lock command name sources > prints each warning as a text line"
      - "integrations/specsmd/src/gate/tests/lock-names.test.ts::createLock names > stops a hanging list command after the timeout and keeps the lock"
      - "integrations/specsmd/src/gate/tests/list-tests.test.ts::listTestNames > reports a null list command and names commands.list"
      - "integrations/specsmd/src/gate/tests/list-tests.test.ts::listTestNames > reports an absent list command key the same way as null"
      - "integrations/specsmd/src/gate/tests/list-tests.test.ts::listTestNames > reports a non-zero exit, missing output and invalid output without throwing"
      - "integrations/specsmd/src/gate/tests/list-tests.test.ts::listTestNames > reports a command that cannot start without throwing"
      - "integrations/specsmd/src/gate/tests/list-tests.test.ts::listTestNames > does not run the command when the report format is not vitest-json"
      - "integrations/specsmd/src/gate/tests/list-tests.test.ts::parseVitestList > throws on invalid JSON and on a wrong shape"
  "lock-names-source-fallback#AC-2":
    tests:
      - "integrations/specsmd/src/gate/tests/test-scan-each.test.ts::static scan of each-calls > keeps the describe.each level"
      - "integrations/specsmd/src/gate/tests/test-scan-each.test.ts::static scan of each-calls > keeps the level of describe.for, suite.each and an each-table with brackets"
      - "integrations/specsmd/src/gate/tests/test-scan-each.test.ts::static scan of each-calls > records a resolved each-test under its plain title with the enclosing levels"
      - "integrations/specsmd/src/gate/tests/test-scan-each.test.ts::static scan of each-calls > ignores member calls such as regex.test"
  "lock-names-source-fallback#AC-3":
    tests:
      - "integrations/specsmd/src/gate/tests/test-scan-each.test.ts::static scan of each-calls > counts unresolved titles"
      - "integrations/specsmd/src/gate/tests/test-scan-each.test.ts::static scan of each-calls > treats every vitest format placeholder of an each-title as unresolved"
  "lock-names-source-fallback#AC-4":
    tests:
      - "integrations/specsmd/src/gate/tests/lock-names.test.ts::lock reader defaults > reads a lock without names_source as scan"
      - "integrations/specsmd/src/gate/tests/lock-names.test.ts::lock reader defaults > validates the new optional keys and still accepts a lock without them"
      - "integrations/specsmd/src/gate/loop/lock-command-names.test.ts::old lock without name sources > green, complete-check and conflict accept an old lock"
      - "integrations/specsmd/src/gate/loop/lock-command-names.test.ts::old lock without name sources > still detects a modified test file against an old lock"
  "lock-names-source-fallback#EC-1":
    tests:
      - "integrations/specsmd/src/gate/tests/lock-names.test.ts::createLock names > an unlisted file falls back to scan"
  "lock-names-source-fallback#EC-2":
    tests:
      - "integrations/specsmd/src/gate/tests/lock-names.test.ts::createLock names > a helper file has no tests and source scan"
  "additive-check-name-source#AC-1":
    tests:
      - "integrations/specsmd/src/gate/tests/lock-names.test.ts::additive check by name source > scan to runner on an unchanged file is not a removal and is recorded"
      - "integrations/specsmd/src/gate/tests/lock-names.test.ts::additive check by name source > an unchanged file whose scanned names changed is not a removal"
  "additive-check-name-source#AC-2":
    tests:
      - "integrations/specsmd/src/gate/tests/lock-names.test.ts::additive check by name source > removing a runner-listed test is a violation"
  "additive-check-name-source#AC-3":
    tests:
      - "integrations/specsmd/src/gate/tests/lock-names.test.ts::additive check by name source > assertion and skip checks apply on a source transition of a changed file"
  "additive-check-name-source#EC-1":
    tests:
      - "integrations/specsmd/src/gate/tests/lock-names.test.ts::additive check by name source > runner to scan is not compared and warns"
properties:
  - { ref: "runner-listed-lock-names#AC-4", test: "integrations/specsmd/src/gate/tests/lock-names.test.ts::snapshotTestFiles properties > sorts the listed names regardless of the listing order" }
  - { ref: "runner-listed-lock-names#EC-2", test: "integrations/specsmd/src/gate/tests/lock-names.test.ts::snapshotTestFiles properties > records the sorted set of the listed names of a file" }
extensions:
  "f-c73b89d4a16b": { epoch: 10, tests: ["integrations/specsmd/src/gate/tests/test-scan-each.test.ts::static scan of tagged-template each-calls > counts a describe.each table with placeholders and keeps its suite level", "integrations/specsmd/src/gate/tests/test-scan-each.test.ts::static scan of tagged-template each-calls > keeps the suite level of a describe.each table without placeholders", "integrations/specsmd/src/gate/tests/test-scan-each.test.ts::static scan of each-calls with a non-literal title > counts an identifier title of describe.each and a call-expression title of test.for"] }
  "f-ebebc5343cd6": { epoch: 10, tests: ["integrations/specsmd/src/gate/tests/test-scan-each.test.ts::static scan of tagged-template each-calls > counts an it.each table with placeholders in the title as unresolved", "integrations/specsmd/src/gate/tests/test-scan-each.test.ts::static scan of tagged-template each-calls > resolves an it.each table without placeholders like the call form"] }
  "f-fba4a432ed24": { epoch: 10, tests: ["integrations/specsmd/src/gate/tests/test-scan-each.test.ts::static scan of each-calls with a non-literal title > counts an identifier title of it.each as unresolved"] }
  "f-b40dc8495997": { epoch: 10, tests: ["integrations/specsmd/src/gate/tests/list-tests.test.ts::listTestNames fallback reason with the command output > includes the output tail of a command that exits non-zero", "integrations/specsmd/src/gate/tests/list-tests.test.ts::listTestNames fallback reason with the command output > includes the output tail of a command that writes no output file", "integrations/specsmd/src/gate/tests/list-tests.test.ts::listTestNames fallback reason with the command output > includes the output tail of a command killed by a signal"] }
```

## Properties

- `runner-listed-lock-names#AC-4`: for any permutation of the list output entries, `snapshotTestFiles` produces the same canonical JSON of the `files` section - `integrations/specsmd/src/gate/tests/lock-names.test.ts::snapshotTestFiles properties > sorts the listed names regardless of the listing order`; generator: two files with unique lowercase alphanumeric names (1-8 each), rotated and reversed listing order
- `runner-listed-lock-names#EC-2`: for any list output, the recorded names of a file are the sorted set of its listed names - `integrations/specsmd/src/gate/tests/lock-names.test.ts::snapshotTestFiles properties > records the sorted set of the listed names of a file`; generator: arrays of 0-12 lowercase alphanumeric names with duplicates

## Manual Criteria

None.

## Extensions

Epoch 2 (requirement change approved by Egor Morozov, extension of additive-check-name-source#AC-1): unchanged file hash => names not compared - `integrations/specsmd/src/gate/tests/lock-names.test.ts::additive check by name source > an unchanged file whose scanned names changed is not a removal`. Pre-lock failure (assertion): `expected 'lock is not additive: a.test.ts: test…' to be undefined` (received `lock is not additive: a.test.ts: test removed "x"`).

- `f-c73b89d4a16b` (epoch 10): Unresolved-title count skips .each calls without a literal title or call table - `integrations/specsmd/src/gate/tests/test-scan-each.test.ts::static scan of tagged-template each-calls > counts a describe.each table with placeholders and keeps its suite level`, `integrations/specsmd/src/gate/tests/test-scan-each.test.ts::static scan of tagged-template each-calls > keeps the suite level of a describe.each table without placeholders`, `integrations/specsmd/src/gate/tests/test-scan-each.test.ts::static scan of each-calls with a non-literal title > counts an identifier title of describe.each and a call-expression title of test.for`
- `f-ebebc5343cd6` (epoch 10): Tagged-template .each calls are neither named nor counted as unresolved - `integrations/specsmd/src/gate/tests/test-scan-each.test.ts::static scan of tagged-template each-calls > counts an it.each table with placeholders in the title as unresolved`, `integrations/specsmd/src/gate/tests/test-scan-each.test.ts::static scan of tagged-template each-calls > resolves an it.each table without placeholders like the call form`
- `f-fba4a432ed24` (epoch 10): Non-literal title of an .each call is skipped without counting it - `integrations/specsmd/src/gate/tests/test-scan-each.test.ts::static scan of each-calls with a non-literal title > counts an identifier title of it.each as unresolved`
- `f-b40dc8495997` (epoch 10): Fallback warning drops the list command output that names the cause - `integrations/specsmd/src/gate/tests/list-tests.test.ts::listTestNames fallback reason with the command output > includes the output tail of a command that exits non-zero`, `integrations/specsmd/src/gate/tests/list-tests.test.ts::listTestNames fallback reason with the command output > includes the output tail of a command that writes no output file`, `integrations/specsmd/src/gate/tests/list-tests.test.ts::listTestNames fallback reason with the command output > includes the output tail of a command killed by a signal`

## Amendments

Epoch 2 (conflict c-cce965a777ba, test-wrong, approved by Egor Morozov): sorted name order in two pre-existing test-scan.test.ts expectations.

Epoch 3 (conflict c-27348fa76146, test-wrong, approved by Egor Morozov): names_source/unresolved_titles and sorted names in two pre-existing lock.test.ts expectations.

Epoch 4 (conflict c-2965e13733d9, test-wrong, approved by Egor Morozov): the previous lock entry of 'removing a runner-listed test is a violation' represents earlier file content (different sha256).

Epoch 5 (conflict c-07220bcadf36, test-wrong, approved by Egor Morozov): the 300 ms command timeout of the timeout case is set after the red gate, so it limits only the list command at lock.

Epoch 6 (conflict c-889e84e26de8, test-wrong, approved by Egor Morozov): selection regex separator `(?: | > )` in select.test.ts; added `selectionFor > matches a title that contains the vitest separator`.

Epoch 7 (conflict c-ec60110e0635, test-wrong, approved by Egor Morozov): the negative example of 'matches a title that contains the vitest separator' is an unrelated name (' / ').

Epoch 8 (conflict c-68ffee7eea30, test-wrong, approved by Egor Morozov, re-lock only; select.test.ts unchanged): scanner ignores member calls such as regex.test; added 'static scan of each-calls > ignores member calls such as regex.test'.

Pre-lock failure of the epoch 8 test (assertion): expected [ 'group > abc', 'group > q', 'group > real', 'group > x', 'phantom', 'skipped > plain' ] to deeply equal [ 'group > real', 'skipped > plain' ].

Conflict c-b3ddab751f7f (test-wrong, approved by Egor Morozov): file integrations/specsmd/test/e2e/harness.ts, LEAN_OVERRIDE sets `list: null` so lean e2e scenarios do not run the real `npx vitest list` on every lock; ref runner-listed-lock-names#AC-2; no test ids added or removed.
