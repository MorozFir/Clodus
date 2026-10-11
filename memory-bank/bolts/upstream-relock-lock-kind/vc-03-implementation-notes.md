---
stage: implement
bolt: upstream-relock-lock-kind
created: 2026-10-11T20:10:00Z
---

# Implementation Notes - upstream-relock

## Summary

The upstream form of `aidlc-gate lock` is implemented: `createUpstreamLock` classifies test files as added, modified or
removed against the previous epoch, checks each against the blob of `<commit>:<path>` by raw bytes (modified files may
alternatively pass the additive check of the previous epoch), and writes the next epoch of kind `upstream`. The command
writes `test-lock.json` and one state event only. Two locked tests contradict the existing additive rules and are
reported as conflicts (see below).

## Files Changed

- [x] `integrations/specsmd/src/gate/tests/lock.ts` - `createUpstreamLock` replaces the stub; snapshot building shared with `createLock` through one helper; upstream branch of `validateTestLock` (kind `upstream`, required `ref`, `commit`, `approved_by`).
- [x] `integrations/specsmd/src/gate/tests/types.ts` - unchanged in this stage; the stub stage already added kind `upstream`, `ref` and `commit` to `LockAmendment`.
- [x] `integrations/specsmd/src/gate/loop/commands-gates.ts` - `runLock` dispatches to the upstream branch when `--upstream` or `--approved-by` is given; phase check, ref resolution through an argument-array git call with the command timeout, lock presence check, state update.
- [x] `integrations/specsmd/src/gate/loop/gate-cli.ts` - `lock` options `--upstream <ref>` and `--approved-by <name>`, both optional.
- [x] `integrations/specsmd/src/hook/bash-rules.ts` - `humanOnlyCommand` returns `lock --upstream` when `lock` is present with `--upstream` or a `--upstream=` word.
- [x] `integrations/specsmd/src/schema/test-lock.schema.json` - kind `upstream`, `ref`, `commit`; `ref`, `commit`, `approved_by` required for that kind.

## Decisions

- **Byte comparison**: the blob is read with `git cat-file blob` as raw bytes and hashed with the same SHA-256 as the lock; no text decoding.
- **Messages for modified files**: the additive messages of the previous epoch are reported verbatim, one per violation; added and removed files get one message each.
- **State event**: the event is appended and `lock_epoch` set, while `updated` keeps its value, because the locked command test requires the state to differ only in `lock_epoch` and history.
- **Option pairing**: `--upstream` without `--approved-by` and the reverse are usage errors before any state is read.
- **Order of checks**: phase, then ref resolution, then lock presence.

## Deviations

None from the plan interpretations; `updated` unchanged is an addition of the locked test not named in interpretation 7.

## Conflicts Raised

- `lock-upstream.test.ts::createUpstreamLock > refuses a hand-merged modified file with fewer assertions` (`upstream-lock-epoch#AC-2`): the merged file has 2 assertions, equal to epoch 1, so the additive check passes while the test expects a decrease from 2 to 1. Conflict `c-bbaa74d1dba8`.
- `lock-upstream.test.ts::upstream entry in the lock > an extension after an upstream epoch compares against the upstream snapshot` (`upstream-lock-epoch#AC-6`): not recorded as a second conflict because the phase moved to awaiting-human. The test expects only the removed-test violation, but the second attempt also lowers assertions from 4 to 2, which the unchanged extension rules report.

## Green Gate

- Last green report: none run in this stage (the orchestrator runs it).
- Attempts in this round: 0

## Dependencies Added

None.

## Developer Notes

`createLock` and `createUpstreamLock` share `currentSnapshot`; the extension path is behaviourally unchanged.

## Round 2

Files changed (all under `integrations/specsmd/src/gate/`): `tests/lock.ts`, `loop/commands-gates.ts`.

- `CreateUpstreamLockOptions` gains optional `baseCommit`. When set, a removed locked file is accepted only if the path exists in the tree of `baseCommit`; otherwise it is refused with `<path>: removed file does not exist at the base commit <id>`. `runUpstreamLock` passes `state.base_commit`.
- `blobAt` first checks presence with `git ls-tree <commit> -- <path>` (new helper `existsAt`). An absent path returns `null`; any non-zero git status from `ls-tree` or `cat-file blob` throws an `Error` carrying git's stderr, so an unreadable blob is no longer read as a removal.
- `resolveCommit` runs `git rev-parse --verify <ref>^{commit}` without `--quiet` and throws `UsageError` (exit 2) naming the ref and containing "ambiguous" when stderr reports `is ambiguous`. Full commit ids and unambiguous refs are unchanged. Nothing is written because the check precedes the lock write.
- No new dependencies, no deviations from the plan, no conflicts raised.
- Checks: build, typecheck, lint, prettier clean; vitest on lock, bash-rules, schema, commands-gates, gate-cli groups: 22 files, 489 tests passed.

## Round 3

Files changed: `integrations/specsmd/src/gate/tests/lock.ts`, `integrations/specsmd/src/gate/loop/commands-gates.ts`.

- Removed file with `baseCommit` given: new helper `existedBefore` accepts the path when it exists at `baseCommit`, or when an earlier `upstream` entry of the previous lock lists the path in `files` and the path exists at that entry's `commit`. Otherwise the refusal text is unchanged.
- `resolveCommit` runs `git -c core.warnAmbiguousRefs=true rev-parse --verify <ref>^{commit}`, so repository config cannot disable the ambiguity warning.
- `existsAt` and `blobAt` throw `GitError` (argv, status, stderr of git) instead of a plain `Error`.
- No new dependencies, no deviations from the plan, no conflicts raised.


## Round 4

Files changed: `integrations/specsmd/src/gate/tests/lock.ts`, `integrations/specsmd/src/hook/bash-rules.ts`.

- `lock.ts`: new helper `inHistory` runs `git log -1 --format=%H <commit> -- <path>` (argument array, git environment, timeout). `existedBefore` falls back to it after the base-commit and earlier-upstream-entry checks, so a removed file whose path appears in the ref history is accepted. A non-zero git status raises `GitError`. A bolt-authored file never in the ref history is still refused with the base-commit message.
- `bash-rules.ts`: `humanOnlyCommand` returns `lock --upstream` for an `aidlc-gate` call containing `lock` when any argument contains `upstream`, `$` or a backtick (previously only `--upstream` and `--upstream=`). Plain `lock` is unchanged.
- No new dependencies, no deviations from the plan, no conflicts raised.
