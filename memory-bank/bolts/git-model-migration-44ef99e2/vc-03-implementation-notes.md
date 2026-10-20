---
stage: implement
bolt: git-model-migration-44ef99e2
created: 2026-10-20T16:30:00Z
---

# Implementation Notes - git-model

## Summary

`aidlc-git migrate [--dry-run]` is implemented in `src/git/migrate/migrate.ts` (plan and apply) and
`src/git/commands/migrate.ts` (command), replacing the stubs. The legacy path is removed: every reader of an intent
block requires `schema: aidlc-git-state/v2` and refuses otherwise with the exact instruction of
`legacy-path-removal#AC-1`; `status` has no `legacy` state or field; `intent finish` fails check `bolt` for a complete
bolt without a block; the Bash guard denies creating old work branch names. The deferred findings f-f2956cc39b06,
f-1b791c22b805, f-a14bd50653ee and f-11e061bfe38e are fixed in `start.ts`, `verify-loop.ts` and `ids/check.ts`;
f-5e3d88dd1043 is covered by the migration of `base_branch` into `target_branch` and the schema check. All 86 planned
tests and the 13 unplanned regression tests pass; no locked test was changed.

## Files Changed

- [x] `integrations/specsmd/src/git/migrate/migrate.ts` - stub replaced. `planMigration` lists the
  `requirements.md` of every intent directory and the `bolt.md` of every bolt directory of the work tree, computes the
  v2 block of each, runs the integration, old-branch and uncommitted-files checks and collects files, "not integrated"
  bolts, warnings and refusals without writing. `applyMigration` refuses a plan with refusals, checks that every
  planned file still has its planned bytes and is not a symbolic link, then writes each file atomically. The
  `NotImplementedError` class is removed. `MigrationFile` gained the planned bytes before and after.
- [x] `integrations/specsmd/src/git/commands/migrate.ts` - stub replaced: runs plan and apply (apply skipped with
  `--dry-run`), prints one line per changed file (`<path>: removed <keys>; added <keys>`, `none` for an empty list),
  one `not integrated: <bolt-id>` line per bolt and `<n> files changed` / `<n> files would change`; JSON result
  `{dry_run, files[{path, kind, removed, added}], not_integrated, warnings, changed}`; refusals exit 3 with every
  refusal under `problems` and on stderr; warnings go to stderr and to the result.
- [x] `integrations/specsmd/src/git/state/git-state.ts` - key lists of the v2 intent and bolt blocks, the schema test
  `isStateV2` and the shared refusal text `unmigratedIntentMessage`.
- [x] `integrations/specsmd/src/git/commands/start-context.ts` - `readIntentGit` refuses a missing block and any block
  without the v2 marker with the migrate instruction (previously only a missing block, with a "legacy intent" text).
  Every command built on it (`bolt start`, `integrate`, `commit --stage`, `sync`, `pr prepare`, `intent finish`,
  `publish`) inherits the check; `readIntegrationIntent` candidates from other worktrees pass the same check.
- [x] `integrations/specsmd/src/git/commands/start.ts` - `intent start` refuses an existing block that is not v2 with
  the migrate instruction; the session check `assertNoActiveSession` skips an unreadable record, or one without an
  `intent`, only when its bolt id ends with an 8-hex hash different from the intent hash (every hashed id for an
  intent without a hash); otherwise it refuses naming the file (f-f2956cc39b06).
- [x] `integrations/specsmd/src/git/state/verify-loop.ts` - `intentBolts` applies the same "foreign only" rule, and a
  bolt directory without `bolt.md` whose `verification/state.json` exists is refused naming the file unless the id is
  foreign (f-1b791c22b805, f-a14bd50653ee).
- [x] `integrations/specsmd/src/git/commands/status.ts` - `State` without `legacy`, `IntentEntry` without `legacy`, the
  text line without the `(legacy)` suffix. The intent block is decided by the `requirements.md` of the first source
  that holds it (current tree, worktrees, branch tips); a block that is not v2 refuses the whole command (exit 3,
  nothing reported). Only v2 blocks are merged. A block with `topic_branch: null` reads integrations from the history
  of `HEAD`.
- [x] `integrations/specsmd/src/git/finish/checks.ts` - a complete bolt without a block is a failure of check `bolt`
  with the message `bolt <bolt-id> has no git block; run aidlc-git migrate`; the warning is gone.
- [x] `integrations/specsmd/src/git/ids/check.ts` - the matcher of `id check` no longer slices topic and intent out of
  old work branch names; it matches `bolt/<bolt-id>`, a branch recorded in `git.branch` of the bolt record, and for a
  plain id (an intent, or a bolt without a hash) a branch segment equal to the id. The `buildBranchName` import is
  dropped (f-11e061bfe38e).
- [x] `integrations/specsmd/src/git/ids/ids.ts` - comment only: "legacy bolts keep the full id" became "bolts of legacy
  intents keep the full id" (CP decision D5); no behaviour change.
- [x] `integrations/specsmd/src/hook/git-rules.ts` - `checkBranchName` denies created names of kind `work` with
  `"<name>" is an old work branch name and cannot be created; bolts run on bolt/<bolt-id> (aidlc-git bolt start <bolt-id> --isolated)`
  followed by the command; a bilingual comment describes the rule. `EXPECTED_NAMES` is unchanged because
  `src/hook/git-hook.ts` still uses it for commit/push, where old work names stay accepted.
- [x] `integrations/specsmd/src/git/commands/commit.ts`, `integrations/specsmd/src/git/commands/integrate-resolve.ts` -
  comments only, updated to the schema check.
- `integrations/specsmd/src/git/cli.ts` - not changed in this stage; the registration of `createMigrateCommand` was
  part of the stub.

## Decisions

- **Text-level block replacement with a read-back check**: the migration replaces only the lines of the top-level
  `git:` entry (the `git:` line and the following indented or blank lines, without trailing blank lines) or appends the
  block at the end of the header, keeping every other byte, the line endings and a BOM. The result is parsed back and
  accepted only when the block reads as planned, every other frontmatter key reads as before and the body bytes are
  equal; otherwise the file is a refusal. `writeGitBlock` with `replace` was not used because it reserializes the whole
  header, which does not guarantee byte identity of the other keys.
- **Values are written as YAML scalars on one line**: plain when YAML reads them back as the same string, quoted
  otherwise, `null` for null; the indentation of the existing block is kept (two spaces for a new block).
- **Unknown keys leave a block unchanged**: a block with keys outside the v2 key set and the known old keys is left
  unchanged and reported as a warning, for v2 blocks (`#EC-1`) and also for blocks without the marker, so no recorded
  value is dropped silently. The real memory bank has no such key.
- **`target_branch`**: a recorded non-empty `target_branch` wins, then the old `base_branch`, then the project
  `target_branch` (`#EC-2`).
- **Checks run only for files that change**: the `integrated_commit` comparison (recorded value resolved to its full
  commit id against `IntegrationHistory.read(root, "HEAD").find(bolt, intent)`), the old branch check (`branch` and
  `work_branch` of the block; refusal for a complete bolt, warning otherwise) and "not integrated" (complete bolt
  without a recorded value and without a derived integration; `integrated_commit: null` counts as no value).
- **Uncommitted check**: `git status --porcelain=v1 -z --untracked-files=all --no-renames` limited to the files that
  would change (literal pathspecs); skipped in a dry run (interpretation 7).
- **Directory entries**: a symbolic link under `memory-bank/intents` or `memory-bank/bolts` is a refusal; a directory
  name that is not an identifier is skipped with a warning; an intent directory without `requirements.md` and a bolt
  directory without `bolt.md` are skipped; a `git` key that is not a mapping is a refusal; `git:` with no value counts
  as no block.
- **Missing `bolt.md` next to a state file**: refused only when `verification/state.json` exists, whatever its phase;
  a bolt directory that holds neither is skipped.

## Deviations

- Interpretation 9 (status reads the block of the first source holding `requirements.md`) is followed exactly; in
  addition only v2 blocks of the other sources are merged into it, so old keys of a stale worktree record are not
  mixed in.
- `MigrationFile` (stub type accepted at CP-B) gained the fields `before` and `after` with the planned bytes, so
  `applyMigration` writes exactly what was planned and detects a change made after planning. The JSON result lists only
  the plan fields.
- The stub files were written while the loop was briefly aborted for the reinit (hook inactive); they contained only
  `NotImplementedError` stubs (accepted at CP-B).

## Conflicts Raised

None

## Green Gate

- Last green report: none yet; the green gate is run by the orchestrator after this stage.
- Attempts in this round: 0 (local runs only)

Local runs (each under `flock -w 3600 /tmp/claude-1000/gate-test-scan-each.lock`, `--maxWorkers=2`):
`src/git/migrate` 6 files, 46 tests passed; the other nine planned files 53 tests passed; `src/git/commands` with
`src/git/migrate` 64 files, 679 passed; the other `src/git` suites with `src/hook/git-*.test.ts` 63 files, 870 passed
and 1 skipped; all of `src/hook` 52 files, 1215 passed; `test/*.test.ts`, `src/autonomy`, `src/run`, `src/vendor`,
`src/metrics` 32 files, 393 passed. `tsc --noEmit`, eslint with zero warnings and prettier pass on the changed files.

Real-data check of `git-block-migration#AC-7` on a temporary clone of this bolt branch (not this repository's memory
bank): `migrate --dry-run` exit 0, 95 files would change, no refusal, no warning, no "not integrated"; after `migrate`,
`status --json` exit 0 with no warning, 11 intents, 85 bolts each reported once, 84 `integrated` with a merge commit
and one `unmerged` (this running bolt), no `legacy` entry. The clone has only its checked-out branch, so the old
branch check had no local old work branches to inspect.

## Dependencies Added

None

## Developer Notes

- After this bolt is integrated, every `aidlc-git` command that reads the intent block of `parallelisation-44ef99e2`
  exits 3 until `aidlc-git migrate` has run on that tree (CP-A D1: the coordinator runs and commits it, and reruns it
  after each later integration of an old-tooling bolt).
- `src/metrics/git-metrics.ts` reads `inception_branch` and `operations_branch` of intent blocks, which the migration
  removes (CP-A D3).
- The unreadable-record rule of `src/git/finish/checks.ts` (records of a hashed intent whose id lacks the hash are
  skipped with a warning) was not part of the findings and is unchanged.
