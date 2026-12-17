---
stage: plan
bolt: integration-suite-run-6d7e2dab
created: 2026-11-06T16:50:00Z
---

# Plan - integration-suite

## Objective

Run the project suite on the topic branch after each `aidlc-git integrate` merge (rollback on failure) and before
`aidlc-git intent finish` (requirements FR-4 and FR-5). Covers the stories suite-configuration, suite-after-integrate,
suite-before-finish and suite-skip-human-only.

## Criteria

### suite-configuration

- `suite-configuration#AC-1`: **Given** no configuration, **When** the suite is resolved, **Then** it is `make check` and `npm run check`
- `suite-configuration#AC-2`: **Given** the default suite, **When** it runs, **Then** the module `bench/search` is tested
- `suite-configuration#AC-3`: **Given** an invalid value, **When** the configuration loads, **Then** it fails with the JSON path
- Edge cases: `none`

### suite-after-integrate

- `suite-after-integrate#AC-1`: **Given** a passing suite, **When** `aidlc-git integrate` runs, **Then** the merge stays, the bolt worktree and branch are removed and the result is recorded
- `suite-after-integrate#AC-2`: **Given** a failing suite, **When** `aidlc-git integrate` runs, **Then** the topic branch returns to the pre-merge commit, worktree and branch stay, and the exit is non-zero with the failed command
- `suite-after-integrate#AC-3`: **Given** a concurrent test run, **When** the suite starts, **Then** it waits on the shared test-run lock
- `suite-after-integrate#AC-4`: **Given** a command over the timeout of `verification.yaml`, **When** it runs, **Then** it is stopped and counts as a failure
- Edge cases: `none`

### suite-before-finish

- `suite-before-finish#AC-1`: **Given** a passing result for the tip, **When** `aidlc-git intent finish` runs, **Then** no new suite run starts
- `suite-before-finish#AC-2`: **Given** no result for the tip, **When** `aidlc-git intent finish` runs, **Then** the suite runs and a failure refuses the finish
- `suite-before-finish#AC-3`: **Given** a commit after the recorded result, **When** `aidlc-git intent finish` runs, **Then** the old result is ignored
- Edge cases: `none`

### suite-skip-human-only

- `suite-skip-human-only#AC-1`: **Given** `--skip-suite --reason <text>` from the terminal, **When** `aidlc-git integrate` runs, **Then** the suite is skipped and the reason is recorded
- `suite-skip-human-only#AC-2`: **Given** `--skip-suite` without a reason, **When** the command runs, **Then** it refuses
- `suite-skip-human-only#AC-3`: **Given** `--skip-suite` under a worker marker, **When** the command runs, **Then** it refuses by itself
- Edge cases: `none`

## Scope

Profile: `ts`

- `production_globs`: `integrations/specsmd/src/**/*.ts` (profile default); the bolt changes
  `integrations/specsmd/src/git/commands/integrate.ts`, `integrations/specsmd/src/git/commands/finish.ts` (the finish
  gate is wired there, `topic-file.ts` stays unchanged), `integrations/specsmd/src/git/config/config.ts`, new `integrations/specsmd/src/git/suite/*.ts`, `memory-bank/git.yaml`
  and `Makefile`
- `test_globs`: profile defaults (`integrations/specsmd/**/*.test.ts`, `test-helpers.*`, `testdata/**`, `test/**`,
  `vitest.config.*`)
- `stub_files`: `integrations/specsmd/src/git/suite/suite.ts` (suite runner), `integrations/specsmd/src/git/suite/results.ts`
  (per-commit result store); declared in `bolt.md` before `aidlc-gate init`
- Public interfaces touched:
  - `memory-bank/git.yaml` key `suite.commands`: array of argument arrays (no shell lines); default
    `[[make, check], [npm, run, check]]`; `loadGitConfig` returns `GitConfig.suite.commands`; an invalid value fails with
    `GitConfigError` naming the JSON path (for example `suite.commands[1][0]`)
  - `Makefile` target `check` also runs `go test -race ./...` in `bench/search` (a separate Go module that the root
    `go test ./...` does not reach)
  - `aidlc-git integrate` options `--skip-suite` and `--reason <text>`; JSON result field `suite`
    (`status`, `commit`, `duration_ms`, `failed_command`, `reason`)
  - `aidlc-git intent finish`: runs the suite for a tip without a passing result
  - `suite.ts`: `runSuite(options)` runs the commands in order in a directory, under `withTestRunLock`, each with the
    `timeouts.command_ms` limit of `verification.yaml` (env `AIDLC_GATE_COMMAND_TIMEOUT_MS` honoured by the same
    reader); stops at the first failing command
  - `results.ts`: `SuiteResult { commit, commands, status: passed|failed|skipped, finished_at, duration_ms,
    failed_command?, reason? }`, stored as `<git-common-dir>/aidlc/suite-results/<commit>.json`; `readSuiteResult`
    returns a result only for the exact 40-hex commit; a `skipped` result never counts as green
  - Result is recorded per commit; the suite run for `finish` reuses a `passed` result of `HEAD` only

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `suite-configuration#AC-1` | integrations/specsmd/src/git/config/config-suite.test.ts :: defaults | no `suite` key and no file |
| `suite-configuration#AC-2` | integrations/specsmd/src/git/suite/check-target.test.ts :: make -n check tests bench/search | dry run of the `check` target |
| `suite-configuration#AC-3` | integrations/specsmd/src/git/config/config-suite.test.ts :: invalid values name the JSON path | non-array, empty command, non-string element |
| `suite-after-integrate#AC-1` | integrations/specsmd/src/git/commands/integrate-suite.test.ts :: passing suite keeps the merge | result file written, worktree and branch removed |
| `suite-after-integrate#AC-2` | integrations/specsmd/src/git/commands/integrate-suite.test.ts :: failing suite rolls back | exit 3, failed command in output |
| `suite-after-integrate#AC-3` | integrations/specsmd/src/git/suite/suite.test.ts :: waits on the shared test-run lock | lock held by the test |
| `suite-after-integrate#AC-4` | integrations/specsmd/src/git/suite/suite.test.ts :: stops a command over the timeout | short timeout through env |
| `suite-before-finish#AC-1` | integrations/specsmd/src/git/commands/finish-suite.test.ts :: passing result of the tip skips the run | |
| `suite-before-finish#AC-2` | integrations/specsmd/src/git/commands/finish-suite.test.ts :: no result runs the suite and a failure refuses | |
| `suite-before-finish#AC-3` | integrations/specsmd/src/git/commands/finish-suite.test.ts :: result of an older commit is ignored | |
| `suite-skip-human-only#AC-1` | integrations/specsmd/src/git/commands/integrate-suite.test.ts :: skip with a reason records it | |
| `suite-skip-human-only#AC-2` | integrations/specsmd/src/git/commands/integrate-suite.test.ts :: skip without a reason refuses | |
| `suite-skip-human-only#AC-3` | integrations/specsmd/src/git/commands/integrate-suite.test.ts :: skip under a worker marker refuses | `AIDLC_ROLE=worker` |

## Properties

- `suite-before-finish#AC-3`: For any recorded commit id and any tip that differs from it, the result of the recorded
  commit SHALL NOT be returned for the tip.
- `suite-configuration#AC-3`: For any `suite.commands` value that is not a non-empty array of non-empty arrays of
  non-empty strings, loading SHALL fail with an error that names the JSON path of the first offending element.

## Security Surface

- Entry points: `suite.commands` of `memory-bank/git.yaml` (repository content); `--skip-suite`, `--reason` of
  `aidlc-git integrate`; `AIDLC_ROLE` of the environment; commit ids used as file names.
- Trust boundaries: `git.yaml` content is executed as commands; the worker role must not skip the suite.
- Sinks: process spawn of the configured argument arrays (no shell, no string interpolation); result file path built
  from a commit id (validated as 40 hex characters); `git reset --hard` in the rollback.
- Not applicable: network, credentials.

## Loop Settings

- Review: one review round after the green gate, at the end of the bolt (`loop.rule_version` 2 of the snapshot)
- `max_fix_passes`: 1 (project default kept)
- Justification: four stories and thirteen criteria, one existing command (`integrate`) with a destructive rollback
  path and one new gate on `intent finish`; public interface risk is covered by one review round and the default single
  fix pass.

## Loop Overrides

none

## Prior Decisions

none (`memory-bank/standards/decision-index.md` does not exist)
