---
stage: implement
bolt: integration-suite-run-6d7e2dab
created: 2026-11-06T18:10:00Z
---

# Implementation Notes - integration-suite

## Summary

The project suite is configured as argument arrays (`suite.commands` in `memory-bank/git.yaml`, default `make check` and
`npm run check`), run by a new runner under the shared test-run lock with the `timeouts.command_ms` limit, and recorded per
commit in the common git directory. `aidlc-git integrate` runs it after the merge and rolls back on failure;
`aidlc-git intent finish` runs it when the tip has no passing result.

## Files Changed

- [x] `integrations/specsmd/src/git/config/config.ts` - `GitConfig.suite.commands` with the default and validation that
  fails with the JSON path of the offending element
- [x] `integrations/specsmd/src/git/suite/suite.ts` - runs the commands in order without a shell under `withTestRunLock`;
  a command over the timeout is stopped and counts as a failure; a command that cannot start is a failure
- [x] `integrations/specsmd/src/git/suite/results.ts` - per-commit result store `<git-common-dir>/aidlc/suite-results/<commit>.json`;
  reads return a result only for the exact 40-hex commit
- [x] `integrations/specsmd/src/git/suite/gate.ts` - new: run-and-record, skip record, passing-result lookup and result texts
  shared by `integrate` and `finish`
- [x] `integrations/specsmd/src/git/commands/integrate.ts` - suite step in the integration path (also `--continue`);
  rollback to the pre-merge commit on failure with exit 3 and the failed command; `--skip-suite` and `--reason`;
  refusal under a worker role
- [x] `integrations/specsmd/src/git/commands/finish.ts` - suite gate before the MR/PR file; a passing result of `HEAD` is
  reused, a missing, older, failed or skipped result triggers a run
- [x] `Makefile` - `check` also runs `go test -race ./...` in `bench/search`
- [x] `memory-bank/git.yaml` - commented `suite` example (the key list of this file is locked by `project-config.test.ts`)

## Decisions

- **Skipped result is not green**: `finish` runs the suite again after a skip, so a skip never lets a branch reach the MR untested.
- **Timeout reader is local**: the reader of `gate/tests/command-timeout.ts` needs a bolt file and is outside the owned paths, so
  `suite.ts` reads `timeouts.command_ms` of `verification.yaml` and `AIDLC_GATE_COMMAND_TIMEOUT_MS` itself.
- **Worker detection** reuses `isWorkerRole` of `gate/loop/worker-role.ts`.

## Deviations

- `memory-bank/git.yaml` holds the `suite` key as a comment, not as an active key (locked key-list test).
- `integrations/specsmd/src/git/test-helpers.ts` was added to `owned_paths` by the coordinator for the no-op suite fixtures.

## Conflicts Raised

- `c-d83c076cb31b`, test `config-suite.test.ts` AC-3 property, criterion `suite-configuration#AC-3`: the fixture wrote an
  empty argument into every fixture repo. Resolved `test-wrong` (fixture argument `0`); lock epoch 2.

## Green Gate

- Last green report: `verification/gates/green-0-1.json` (attempt 1 failed in the worker environment; rerun by the coordinator)
- Attempts in this round: 1 so far

## Dependencies Added

none

## Developer Notes

Full-suite gate runs need `AIDLC_ROLE` unset: 50 unrelated tests fail when it is `worker`.
