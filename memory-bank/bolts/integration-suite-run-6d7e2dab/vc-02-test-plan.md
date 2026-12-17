---
stage: test
bolt: integration-suite-run-6d7e2dab
created: 2026-11-06T17:30:00Z
---

# Test Plan - integration-suite

## Summary

Five test files, 40 tests (table rows counted), 2 of them property tests (fast-check), no manual criteria. Every test was
run with `npx vitest run <files>` against the stubs and fails for an accepted reason: 29 on an assertion (the key
`suite` is still unknown to `loadGitConfig`, `--skip-suite` is still an unknown option of `integrate`, and `make -n check`
does not reach `bench/search`; the configuration property reports `AssertionError` as the cause of the property
failure), 11 with the sentinel `NotImplementedError` of the stubs `suite.ts` and `results.ts` (the property test of the
result store reports it as the cause of the property failure).

Organisation:

- Configuration (`config-suite.test.ts`): defaults and validation of `suite.commands` through `loadGitConfig` and
  `validateGitConfig`; `GitConfig.suite` is read through a cast because the implementer adds the field.
- Runner (`suite.test.ts`): `runSuite` in a temporary repository with node probe commands that record the directory,
  `HEAD`, arguments, start time and whether `<git-common-dir>/aidlc/test-run.lock/.lock` existed during the call. The
  lock test holds the lock with `withTestRunLock` and checks that no command starts before the release.
- Commands (`integrate-suite.test.ts`, `finish-suite.test.ts`): `aidlc-git integrate` and `aidlc-git intent finish` in
  process on the existing fixtures `makeWorkEnv` and `makeDeliveryEnv`, with `suite.commands` set through `configExtra`
  to probe commands; result files are read and written at `<git-common-dir>/aidlc/suite-results/<commit>.json`.
- Makefile (`check-target.test.ts`): `make -n check` in the repository root (dry run, nothing executes), and the suite
  of the repository's own `memory-bank/git.yaml`.

Contract choices fixed by these tests where the plan leaves room:

- `runSuite({ cwd, commands, env })` resolves to `{ status, commands, duration_ms, failed_command? }`; a command that
  cannot start, a non-zero exit and a timeout are failures that name the command; the following commands do not run.
- A failing suite after `integrate` exits 3; the failed command is named in the output.
- `--skip-suite` without a non-blank `--reason` is refused with exit 2 or 3, not as an unknown option, and the message
  names `--reason`; under `AIDLC_ROLE=worker` it is refused with exit 3 naming `--skip-suite`.
- A `failed` or `skipped` result of the tip is not a passing result: `intent finish` runs the suite again.
- `readSuiteResult` returns no result for an abbreviated id or a path built on the id of a recorded commit.

Open item for the plan (not written, outside `owned_paths`): with the default suite (`make check`, `npm run check`),
every existing test that runs `integrate` or `intent finish` in a temporary repository through the shared fixtures of
`integrations/specsmd/src/git/test-helpers.ts` (`makeWorkEnv`, `makeDeliveryEnv`, `makeTopicEnv`, `makeHistoryRepo`)
would run `make check` there, fail and roll back. Those fixtures need `suite:` lines of a passing command (for example
`[<node>, "-e", ""]`) whenever `configExtra` does not configure `suite:` itself. The file is a locked test file, so the
change belongs to this stage; the write was denied by the bolt permission profile because the path is not in
`owned_paths`, and is escalated.

## Tests

- `integrations/specsmd/src/git/config/config-suite.test.ts` - default suite with no file, with a file without the key
  and in `DEFAULT_GIT_CONFIG`; configured arrays returned as given; eight invalid values each naming their JSON path;
  property over invalid values (suite-configuration AC-1, AC-3)
- `integrations/specsmd/src/git/suite/check-target.test.ts` - `make -n check` runs `go test -race ./...` in
  `bench/search`; the repository suite contains `make check` (suite-configuration AC-2)
- `integrations/specsmd/src/git/suite/suite.test.ts` - order, directory and literal arguments (no shell); stop at the
  first failure; a command that cannot start; wait on and hold the shared test-run lock; timeout from
  `verification.yaml` and from `AIDLC_GATE_COMMAND_TIMEOUT_MS` stops the process and counts as a failure
  (suite-after-integrate AC-1..AC-4)
- `integrations/specsmd/src/git/commands/integrate-suite.test.ts` - passing suite on the merge in the topic worktree,
  merge kept, worktree and branch removed, JSON field `suite` and result file; failing suite rolls back to the pre-merge
  commit and keeps worktree and branch; `--skip-suite` with a reason, without a reason, under a worker marker
  (suite-after-integrate AC-1, AC-2; suite-skip-human-only AC-1..AC-3)
- `integrations/specsmd/src/git/commands/finish-suite.test.ts` - passing result of the tip reused (recorded file and a
  second finish); no result runs the suite (pass and failure); `skipped` and `failed` results are not passing; a result
  of an older commit is ignored; result store round trip and property (suite-before-finish AC-1..AC-3)

## Stubs

- `integrations/specsmd/src/git/suite/results.ts` - `NotImplementedError` (sentinel), `SuiteStatus`, `SuiteResult`,
  `suiteResultPath(commonDir, commit)` (throws), `writeSuiteResult(commonDir, result)` and
  `readSuiteResult(commonDir, commit)` (reject with the sentinel)
- `integrations/specsmd/src/git/suite/suite.ts` - `SuiteCommand`, `RunSuiteOptions { cwd, commands, env }`,
  `SuiteRun { status, commands, duration_ms, failed_command? }`, `runSuite(options)` (rejects with the sentinel)

Test support file (test glob, not a stub): `integrations/specsmd/src/git/suite/test-helpers.ts` - probe commands, the
`suite:` lines of `git.yaml`, `commonDirOf`, `resultFileOf`, `isAlive`, `TERMINAL_ENV` (worker markers cleared).

## Traceability

The gates read exactly one fenced block with the info string `yaml aidlc-traceability` from this file, so keep a
single block and keep its keys unchanged. Test ids are `<file>::<full test name>`: the vitest full name joins the
describe and test titles with ` > `; Go uses `TestName/subtest`. Every criterion from `vc-01-plan.md` appears under
`criteria` with either `tests` or a `manual` reason. `criteria` stays a flat map keyed by criterion reference however
many criteria the bolt has; it is not split or paginated. Write `properties: []` when there are no property tests and
`extensions: {}` until the verify loop adds entries.

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "suite-configuration#AC-1": { tests: ["integrations/specsmd/src/git/config/config-suite.test.ts::suite.commands defaults > suite-configuration AC-1 without memory-bank/git.yaml the suite is make check and npm run check", "integrations/specsmd/src/git/config/config-suite.test.ts::suite.commands defaults > suite-configuration AC-1 a git.yaml without the suite key resolves to the default suite", "integrations/specsmd/src/git/config/config-suite.test.ts::suite.commands defaults > suite-configuration AC-1 DEFAULT_GIT_CONFIG holds the default suite", "integrations/specsmd/src/git/config/config-suite.test.ts::suite.commands defaults > suite-configuration AC-1 configured argument arrays replace the default suite as given"] }
  "suite-configuration#AC-2": { tests: ["integrations/specsmd/src/git/suite/check-target.test.ts::make check of the default suite > suite-configuration AC-2 make -n check tests bench/search with go test -race ./...", "integrations/specsmd/src/git/suite/check-target.test.ts::make check of the default suite > suite-configuration AC-2 the suite of this repository runs make check"] }
  "suite-configuration#AC-3": { tests: ["integrations/specsmd/src/git/config/config-suite.test.ts::suite.commands validation > suite-configuration AC-3 'a shell line instead of an array' fails to load with GitConfigError naming 'suite.commands'", "integrations/specsmd/src/git/config/config-suite.test.ts::suite.commands validation > suite-configuration AC-3 'an empty list' fails to load with GitConfigError naming 'suite.commands'", "integrations/specsmd/src/git/config/config-suite.test.ts::suite.commands validation > suite-configuration AC-3 'a mapping' fails to load with GitConfigError naming 'suite.commands'", "integrations/specsmd/src/git/config/config-suite.test.ts::suite.commands validation > suite-configuration AC-3 'an empty command' fails to load with GitConfigError naming 'suite.commands[0]'", "integrations/specsmd/src/git/config/config-suite.test.ts::suite.commands validation > suite-configuration AC-3 'a shell line as the second command' fails to load with GitConfigError naming 'suite.commands[1]'", "integrations/specsmd/src/git/config/config-suite.test.ts::suite.commands validation > suite-configuration AC-3 'an empty program' fails to load with GitConfigError naming 'suite.commands[1][0]'", "integrations/specsmd/src/git/config/config-suite.test.ts::suite.commands validation > suite-configuration AC-3 'a number argument' fails to load with GitConfigError naming 'suite.commands[1][1]'", "integrations/specsmd/src/git/config/config-suite.test.ts::suite.commands validation > suite-configuration AC-3 'a null argument' fails to load with GitConfigError naming 'suite.commands[0][1]'"] }
  "suite-after-integrate#AC-1": { tests: ["integrations/specsmd/src/git/commands/integrate-suite.test.ts::integrate runs the suite on the merge > suite-after-integrate AC-1 passing suite keeps the merge, removes the bolt worktree and branch and records the result", "integrations/specsmd/src/git/suite/suite.test.ts::runSuite commands > suite-after-integrate AC-1 runs every command in order in the directory, passes the arguments without a shell and reports passed"] }
  "suite-after-integrate#AC-2": { tests: ["integrations/specsmd/src/git/commands/integrate-suite.test.ts::integrate runs the suite on the merge > suite-after-integrate AC-2 failing suite rolls back the topic branch to the pre-merge commit, keeps the bolt worktree and branch and exits 3 naming the failed command", "integrations/specsmd/src/git/suite/suite.test.ts::runSuite commands > suite-after-integrate AC-2 stops at the first failing command, reports failed and names that command", "integrations/specsmd/src/git/suite/suite.test.ts::runSuite commands > suite-after-integrate AC-2 a command that cannot start is a failure naming it"] }
  "suite-after-integrate#AC-3": { tests: ["integrations/specsmd/src/git/suite/suite.test.ts::runSuite and the shared test-run lock > suite-after-integrate AC-3 waits on the shared test-run lock and runs its commands only after the holder releases it", "integrations/specsmd/src/git/suite/suite.test.ts::runSuite and the shared test-run lock > suite-after-integrate AC-3 holds the shared test-run lock while its commands run"] }
  "suite-after-integrate#AC-4": { tests: ["integrations/specsmd/src/git/suite/suite.test.ts::runSuite command timeout > suite-after-integrate AC-4 stops a command over the timeout of 'verification.yaml' and counts it as a failure", "integrations/specsmd/src/git/suite/suite.test.ts::runSuite command timeout > suite-after-integrate AC-4 stops a command over the timeout of 'the environment variable' and counts it as a failure"] }
  "suite-before-finish#AC-1": { tests: ["integrations/specsmd/src/git/commands/finish-suite.test.ts::intent finish and the suite result of the tip > suite-before-finish AC-1 passing result of the tip skips the run", "integrations/specsmd/src/git/commands/finish-suite.test.ts::intent finish and the suite result of the tip > suite-before-finish AC-1 a second finish of the same tip reuses the passing result of the first and starts no run"] }
  "suite-before-finish#AC-2": { tests: ["integrations/specsmd/src/git/commands/finish-suite.test.ts::intent finish and the suite result of the tip > suite-before-finish AC-2 no result runs the suite on the tip and a passing run lets the finish complete", "integrations/specsmd/src/git/commands/finish-suite.test.ts::intent finish and the suite result of the tip > suite-before-finish AC-2 no result runs the suite and a failure refuses", "integrations/specsmd/src/git/commands/finish-suite.test.ts::intent finish and the suite result of the tip > suite-before-finish AC-2 a 'skipped' result of the tip is not a passing result: the suite runs and its failure refuses", "integrations/specsmd/src/git/commands/finish-suite.test.ts::intent finish and the suite result of the tip > suite-before-finish AC-2 a 'failed' result of the tip is not a passing result: the suite runs and its failure refuses"] }
  "suite-before-finish#AC-3": { tests: ["integrations/specsmd/src/git/commands/finish-suite.test.ts::intent finish and the suite result of the tip > suite-before-finish AC-3 result of an older commit is ignored", "integrations/specsmd/src/git/commands/finish-suite.test.ts::suite results of a commit > suite-before-finish AC-3 a written result is read back for exactly its commit", "integrations/specsmd/src/git/commands/finish-suite.test.ts::suite results of a commit > suite-before-finish AC-3 'an abbreviated id' of a recorded commit does not return its result", "integrations/specsmd/src/git/commands/finish-suite.test.ts::suite results of a commit > suite-before-finish AC-3 'a path through the id' of a recorded commit does not return its result"] }
  "suite-skip-human-only#AC-1": { tests: ["integrations/specsmd/src/git/commands/integrate-suite.test.ts::integrate --skip-suite > suite-skip-human-only AC-1 skip with a reason from the terminal merges without running the suite and records the reason"] }
  "suite-skip-human-only#AC-2": { tests: ["integrations/specsmd/src/git/commands/integrate-suite.test.ts::integrate --skip-suite > suite-skip-human-only AC-2 skip without a reason refuses 'without --reason' and nothing is merged", "integrations/specsmd/src/git/commands/integrate-suite.test.ts::integrate --skip-suite > suite-skip-human-only AC-2 skip without a reason refuses 'with an empty --reason' and nothing is merged", "integrations/specsmd/src/git/commands/integrate-suite.test.ts::integrate --skip-suite > suite-skip-human-only AC-2 skip without a reason refuses 'with a blank --reason' and nothing is merged"] }
  "suite-skip-human-only#AC-3": { tests: ["integrations/specsmd/src/git/commands/integrate-suite.test.ts::integrate --skip-suite > suite-skip-human-only AC-3 skip under a worker marker refuses by itself with exit 3 and nothing is merged"] }
properties:
  - { ref: "suite-before-finish#AC-3", test: "integrations/specsmd/src/git/commands/finish-suite.test.ts::suite results of a commit > suite-before-finish AC-3 property: the result of a recorded commit is never returned for a tip that differs from it" }
  - { ref: "suite-configuration#AC-3", test: "integrations/specsmd/src/git/config/config-suite.test.ts::suite.commands validation > suite-configuration AC-3 property: any value that is not a non-empty array of non-empty arrays of non-empty strings fails naming the JSON path of the first offending element" }
extensions: {}
```

## Properties

- `suite-before-finish#AC-3`: For any recorded commit id and any tip that differs from it, the result of the recorded
  commit SHALL NOT be returned for the tip -
  `integrations/specsmd/src/git/commands/finish-suite.test.ts::suite results of a commit > suite-before-finish AC-3 property: the result of a recorded commit is never returned for a tip that differs from it`;
  generator: pairs of distinct 40-character lowercase hex ids and a status (`passed`, `failed`, `skipped`), written
  into one store across runs; a read for the tip may only return a result whose `commit` is the tip.
- `suite-configuration#AC-3`: For any `suite.commands` value that is not a non-empty array of non-empty arrays of
  non-empty strings, loading SHALL fail with an error that names the JSON path of the first offending element -
  `integrations/specsmd/src/git/config/config-suite.test.ts::suite.commands validation > suite-configuration AC-3 property: any value that is not a non-empty array of non-empty arrays of non-empty strings fails naming the JSON path of the first offending element`;
  generator: non-list values (string, integer, boolean, empty list, mapping) and lists of valid commands with one
  invalid command inserted (empty list, string, integer, null, mapping, or a command with an empty string, integer,
  boolean, null, list or mapping element); the oracle computes the first offending JSON path in document order. A
  top-level `null` is not generated: the plan does not say whether `commands: null` means "absent".

## Manual Criteria

none

## Extensions

No findings extended; no new test ids.

### Amendments

Conflict `c-d83c076cb31b` resolved `test-wrong`. The amended tests keep their ids and their assertions:

- `integrations/specsmd/src/git/suite/suite.test.ts::runSuite command timeout > suite-after-integrate AC-4 stops a
  command over the timeout of $label and counts it as a failure` (both cases): the configured command timeout is
  raised from 400 ms to 3000 ms (`timeouts.command_ms` in `verification.yaml` and
  `AIDLC_GATE_COMMAND_TIMEOUT_MS`), because node start-up of the sleeper probe can exceed 400 ms under the full
  parallel run, so the probe did not write its pid file before it was stopped. The sleeper still runs for 60 s; the
  test still asserts `failed`, the slow command as `failed_command`, no later command, elapsed under 15 s and the
  stopped process.
- `integrations/specsmd/src/git/suite/suite.test.ts::runSuite and the shared test-run lock > suite-after-integrate AC-3
  waits on the shared test-run lock and runs its commands only after the holder releases it`: lint fix only
  (`@typescript-eslint/only-throw-error`); a rejection of `runSuite` that is not an `Error` is wrapped in an `Error`
  before it is rethrown. Assertions unchanged.
- `integrations/specsmd/src/git/config/config-suite.test.ts` (property test at line 212): lint fix only
  (`@typescript-eslint/no-unnecessary-condition`); `expected ?? ""` becomes `expected`, already narrowed to `string`
  by `fc.pre(expected !== null)`. Assertion unchanged.
- `integrations/specsmd/src/git/test-helpers.ts`: fixture argument `'0'` fixed by the coordinator before this
  amendment.
