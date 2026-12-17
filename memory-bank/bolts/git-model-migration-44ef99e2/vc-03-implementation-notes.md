---
stage: implement
bolt: git-model-migration-44ef99e2
created: 2026-10-20T18:02:10Z
---

# Implementation Notes - git-model

## Summary

This loop re-applies the production changes of commit `e72e313` (first loop) to the eleven files that the reduced
plan owns, and leaves out the migrate module. The files `src/git/migrate/migrate.ts` and `src/git/commands/migrate.ts`
are not restored, and `src/git/cli.ts` is still identical to the base `a076594`. After the re-application, both
refusal texts were changed to the strings that the reduced plan defines. Every helper name and comment that pointed to
`aidlc-git migrate` or to "unmigrated" records was reworded. Intents without a `git:` block of schema
`aidlc-git-state/v2` are refused with exit 3. `status` no longer has a `legacy` state or field. `intent finish` reports
a complete bolt without a block as a failure of check `bolt`. The Bash guard denies creating old work branch names. The
session and verify-loop scans skip a record that cannot be read only when its id belongs to another intent. `id check`
no longer reads ids out of parts of branch names. The conversion of the existing blocks is not production code: it is
the one-off script `memory-bank/bolts/git-model-migration-44ef99e2/scripts/convert-git-blocks.mjs`.

## Files Changed

All paths are relative to `integrations/specsmd/`.

- [x] `src/git/state/git-state.ts` - adds the schema check `isStateV2` and two text builders. `unconvertedIntentMessage`
  gives `intent <intent-id> has no git block of schema aidlc-git-state/v2; convert its git block to schema
  aidlc-git-state/v2`. `unconvertedBoltMessage` gives `bolt <bolt-id> has no git block; convert it to schema
  aidlc-git-state/v2`. The key-set constants `INTENT_BLOCK_KEYS` and `BOLT_BLOCK_KEYS` of `e72e313` were dropped,
  because only the migrate module used them. The doc comment of `readGitBlock` now says "records not converted, planned
  bolts".
- [x] `src/git/commands/start-context.ts` - `readIntentGit` refuses (exit 3) an intent whose block is missing or is not
  of schema `aidlc-git-state/v2`, with the intent instruction. Before, only a missing block was refused, with a
  "legacy intent" text.
- [x] `src/git/commands/integrate-resolve.ts` - doc comment only. The worktree fallback runs its candidates through the
  same `readIntentGit` schema check.
- [x] `src/git/commands/start.ts` - `intent start` refuses a recorded block that is not v2. `assertNoActiveSession`
  skips a record that cannot be read or names no intent only when its bolt id ends with an 8-hex hash that differs
  from the intent hash. For an unhashed intent this means any hashed id. Every other unreadable record is refused
  naming the file (f-f2956cc39b06).
- [x] `src/git/commands/status.ts` - the `legacy` member is removed from `State`, and the `legacy` field from
  `IntentEntry` and from the text output. A new `intentBlock` takes the deciding `requirements.md`, which is the first
  tree that holds the file, otherwise the first local branch tip. It refuses the intent when that block is not v2, and
  merges only v2 blocks. When an intent has `topic_branch: null`, the integrations of its bolts are read from the
  history of `HEAD`. `status` without `--intent` exits 3 on the first unconverted intent and gives no partial result.
- [x] `src/git/commands/commit.ts` - comment only. It describes the refusal of a non-v2 block by `readIntentGit`.
- [x] `src/git/finish/checks.ts` - a complete bolt without a `git:` block now adds a failure of check `bolt` with the
  bolt instruction, not the old "legacy bolt" warning. Comments reworded.
- [x] `src/git/state/verify-loop.ts` - `intentBolts` uses the same "foreign only" skip rule as `bolt start`. A bolt
  directory with no `bolt.md` but with `verification/state.json` is refused naming the file, unless its id is foreign
  (f-1b791c22b805, f-a14bd50653ee).
- [x] `src/git/ids/check.ts` - `matcherOf` matches `bolt/<bolt-id>` and the branches recorded in `git.branch` of the
  bolt record. For plain ids it also matches a branch segment equal to the id. The matching of old work branch names
  rebuilt through `buildBranchName` is removed, together with its import (f-11e061bfe38e).
- [x] `src/git/ids/ids.ts` - comment of `boltSegment` reworded so that the literal text "legacy bolt" no longer appears
  (AC-4, D5 of the first loop).
- [x] `src/hook/git-rules.ts` - `checkBranchName` denies creating a branch of kind `work`, naming
  `bolt/<bolt-id>` and `aidlc-git bolt start <bolt-id> --isolated`. Commit and push on an existing old work branch are
  not checked by this rule.

## Decisions

- **Re-application by file checkout**: the eleven files were taken from `e72e313` as they are, then edited. No
  production file outside the owned list was touched, and `src/git/cli.ts` matches `a076594`.
- **Helper names**: `unmigratedIntentMessage` of the first loop is now `unconvertedIntentMessage`. The bolt text moved
  into `unconvertedBoltMessage` in `git-state.ts`, next to the intent text, so both instructions are built from
  `GIT_STATE_V2` in one place. Neither text names a command.
- **Key sets removed**: `INTENT_BLOCK_KEYS` / `BOLT_BLOCK_KEYS` were exported only for the migrate module. No
  remaining production or test file imports them, so they are not kept.
- **Interpretations of the first loop kept**: the deciding record of `status` is the first source that holds the file,
  and an unhashed intent treats every hashed bolt id as foreign (test-author interpretation d).

## Deviations

None from `vc-01-plan.md`. The plan lists `src/git/commands/commit.ts` as comment-only and `src/git/ids/ids.ts` as
comment-only, and that is all that changed in them.

## Conflicts Raised

None.

## Green Gate

- Last green report: none yet. The green gate of this loop runs after this stage.
- Attempts in this round: 0

## Dependencies Added

None.

## Developer Notes

- After this bolt is integrated, every `aidlc-git` command that reads the intent block (`status`, `bolt start`,
  `integrate`, `sync`, `pr prepare`, `intent finish`, `intent start`, `publish`, `release`, `hotfix`, the intent-stage
  `commit`) refuses the v1 block of `parallelisation-44ef99e2` until the conversion script has run on the topic
  worktree; the bolt-stage `commit --bolt` reads only the bolt record and is not refused (f-553f15217bc6, accepted). This is constraint D1 of the plan. The script is
  `memory-bank/bolts/git-model-migration-44ef99e2/scripts/convert-git-blocks.mjs`, and it has no locked tests.
- Local runs before the green gate: the ten planned test files (58 tests) passed. These also passed: `src/git/commands`,
  the rest of `src/git`, `src/hook/git-*`, the other `src/hook` suites, `test/`, `src/gate`. In the batch `src/bin`,
  `src/metrics`, `src/models`, `src/schema`, `src/shared`, `src/vendor`, two launcher tests failed. They are
  `src/shared/launchers.test.ts` (aidlc-metrics launcher) and `src/models/cli/launcher.test.ts` (aidlc-models
  launcher). Their sources are not part of this diff, and their cause was not investigated in this stage.
