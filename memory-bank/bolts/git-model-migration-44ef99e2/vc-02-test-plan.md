---
stage: test
bolt: git-model-migration-44ef99e2
created: 2026-10-20T14:30:00Z
---

# Test Plan - git-model

## Summary

Fifteen new test files (plus the fixture module `src/git/migrate/test-helpers.ts`) hold 86 planned tests: 82 example
tests and 4 property tests (8 property links). They cover the 25 criteria of the stories git-block-migration and
legacy-path-removal and the 5 deferred findings. One criterion is automated and also has a manual part
(`git-block-migration#AC-7`); two are manual (`legacy-path-removal#AC-7`, `#EC-3`). 13 more tests pin behaviour that
already holds (see "Unplanned regression tests"); they pass at red and are not in the traceability block.

`aidlc-git migrate` is driven in process through `runGitCli` on temporary repositories with a bare remote. The
fixtures copy the record shapes of this repository: the v1 intent blocks of `gate-stability-scope-e4146226` (every
stage key), `git-workflow-87d7fac1` (no `topic_worktree`), `gate-checkpoint-reject-eaffd9bd` (no `provider`) and
`parallelisation-44ef99e2` (`inception_branch: null`); intents without a block in status `complete` and
`units-defined`; v1 bolt blocks with `integrated_commit`, `work_branch` inside the block and as a top-level key; bolts
without a block; historical `merge(<intent>): integrate bolt <bolt-id>` merges without trailers; trailer merges; and
topic branches that do not exist locally. The project `target_branch` of the fixture is `main`, so tests can tell
"old `base_branch`" (`dev`) apart from "project target". "Byte-identical outside the block" is checked by
`outsideBlock`: the file text without the `git:` line and its indented lines is compared byte for byte.

The legacy-path criteria drive the existing commands (`status`, `bolt start`, `integrate`, `commit`, `sync`,
`pr prepare`, `intent finish`, `id check`, the Bash guard), so a missing behaviour fails as an assertion. Each planned
test was run against the current code with the stubs in place. Every planned test
fails with vitest `AssertionError`: for `migrate` the stub makes the CLI exit with `internal error: migrate`. The
fixtures were also checked against a throwaway prototype of the new behaviour, kept only in the scratchpad and never
in the worktree. Every planned test passed against that prototype except the AC-4 source checks, which also need the
comment in `src/git/ids/ids.ts` reworded (see "Notes for the implementer").

## Tests

- `integrations/specsmd/src/git/migrate/migrate-intent.test.ts` - git-block-migration AC-2 (four block shapes, old
  `base_branch: main` kept), EC-2 (empty string, empty value), EC-6; property of AC-2/AC-3 (only the bytes of the block
  change).
- `integrations/specsmd/src/git/migrate/migrate-bolt.test.ts` - git-block-migration AC-3 (historical merge, trailer
  merge, `work_branch` inside the block, top-level `work_branch` kept, v2 block with leftover `integrated_commit`).
- `integrations/specsmd/src/git/migrate/migrate-legacy.test.ts` - git-block-migration AC-4 (null blocks for intents in
  any status and complete bolts; planned and in-progress bolts untouched), EC-5 (not integrated, with no block and
  with `integrated_commit: null`).
- `integrations/specsmd/src/git/migrate/migrate-dry-run.test.ts` - git-block-migration AC-1 (JSON and text of the dry
  run, clean `git status --porcelain`), AC-6 (second run committed and uncommitted, dry run on a migrated tree), EC-1
  (v2 block with unknown keys, intent and bolt); properties of AC-1 and AC-6.
- `integrations/specsmd/src/git/migrate/migrate-refusals.test.ts` - git-block-migration AC-5 (wrong
  `integrated_commit`, no derivable integration, unmerged old work branch, merged branch accepted, all causes listed in
  one refusal, dry run refuses), AC-8 (modified, staged and untracked files; an uncommitted unchanged file does not
  block), EC-3 (`bolt.md`, `requirements.md`), EC-4; refusal property (AC-5, AC-8, EC-3, EC-4).
- `integrations/specsmd/src/git/migrate/migrate-status.test.ts` - git-block-migration AC-7 (fixture part),
  legacy-path-removal EC-2 (status and intent finish), f-5e3d88dd1043.
- `integrations/specsmd/src/git/commands/legacy-intent-refusal.test.ts` - legacy-path-removal AC-1 and AC-2: one test
  per command (`status --intent`, `bolt start`, `integrate`, `commit --stage inception`, `sync`, `pr prepare`,
  `intent finish`). The AC-2 tests run four unmigrated blocks: v1 with `base_branch`, v1 with `inception_branch` and
  providers, the v2 keys without the schema marker, and `schema: aidlc-git-state/v1`. Each asserts exit 3, the exact
  message and that no ref, worktree or file changed.
- `integrations/specsmd/src/git/finish/checks-legacy-bolt.test.ts` - legacy-path-removal AC-3 (CLI failure of check
  `bolt`; `checkBolts` reports a failure and no warning).
- `integrations/specsmd/src/git/commands/status-no-legacy.test.ts` - legacy-path-removal AC-4 (runtime JSON and text,
  source scan for "legacy bolt", status result types), EC-4 (intent without a block, intent with a v1 block).
- `integrations/specsmd/src/hook/git-rules-old-work-branch.test.ts` - legacy-path-removal AC-5, Bash guard part: every
  creation form of an old work name is denied, on a topic and on a protected branch.
- `integrations/specsmd/src/hook/git-hook-old-work-branch.test.ts` - legacy-path-removal AC-5, repository hook part:
  regression only.
- `integrations/specsmd/src/git/commands/legacy-id-accepted.test.ts` - legacy-path-removal AC-6 (`verification-agents`
  and `model-selection` after migrate), EC-1 (a planned bolt keeps no block through migrate and gets a v2 block at
  `bolt start`).
- `integrations/specsmd/src/git/commands/start-legacy-unreadable.test.ts` - f-f2956cc39b06.
- `integrations/specsmd/src/git/state/verify-loop-legacy.test.ts` - f-1b791c22b805, f-a14bd50653ee (`sync` and
  `integrate`).
- `integrations/specsmd/src/git/ids/check-old-work-branch.test.ts` - f-11e061bfe38e.

Support file: `integrations/specsmd/src/git/migrate/test-helpers.ts`. It holds the repository, record texts,
historical and trailer merges, the mixed tree with its expected `removed`/`added` keys, and the readers (`outsideBlock`,
`blockOf`, `migrationResult`). It is excluded from the build and from coverage by name.

## Stubs

- `integrations/specsmd/src/git/migrate/migrate.ts` - `NotImplementedError`, types `MigrationFile`, `MigrationPlan`,
  `MigrationOptions`, `planMigration(options): Promise<MigrationPlan>` and `applyMigration(root, plan): Promise<void>`,
  both rejecting with `NotImplementedError`.
- `integrations/specsmd/src/git/commands/migrate.ts` - `createMigrateCommand(): CommandSpec` (`migrate`, option
  `--dry-run`); `run` rejects with `NotImplementedError`.
- `integrations/specsmd/src/git/cli.ts` - only the import and the registration line `createMigrateCommand()`.

The three files are declared in `verification.stub_files` of `bolt.md`. With them in place, `tsc --noEmit`, eslint
and prettier pass, and the planned tests fail as assertions (`internal error: migrate` for every `migrate` run).

## Traceability

The gates read exactly one fenced block with the info string `yaml aidlc-traceability` from this file, so keep a
single block and keep its keys unchanged. Test ids are `<file>::<full test name>`. The deferred findings are keyed by
their finding id under `criteria`, so their tests belong to the red set of stage 2 (no fix-loop epoch).

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "git-block-migration#AC-1": { tests: ["integrations/specsmd/src/git/migrate/migrate-dry-run.test.ts::migrate --dry-run > git-block-migration#AC-1 the dry run exits 0, lists each file that would change with its kind and the keys removed and added, and git status --porcelain is empty afterwards", "integrations/specsmd/src/git/migrate/migrate-dry-run.test.ts::migrate --dry-run > git-block-migration#AC-1 the text of the dry run has a line per changed file naming its removed and added keys, no line for an unchanged file and the count of files that would change"] }
  "git-block-migration#AC-2": { tests: ["integrations/specsmd/src/git/migrate/migrate-intent.test.ts::migration of v1 intent blocks > git-block-migration#AC-2 a block with every stage key and the providers (gate-stability-scope-e4146226) becomes schema, topic_branch, target_branch from base_branch, topic_worktree and provider, and the rest of requirements.md is byte-identical", "integrations/specsmd/src/git/migrate/migrate-intent.test.ts::migration of v1 intent blocks > git-block-migration#AC-2 a block without topic_worktree and provider (git-workflow-87d7fac1) becomes schema, topic_branch and target_branch only: keys absent before stay absent", "integrations/specsmd/src/git/migrate/migrate-intent.test.ts::migration of v1 intent blocks > git-block-migration#AC-2 a block without provider (gate-checkpoint-reject-eaffd9bd) becomes schema, topic_branch, target_branch and topic_worktree without a provider key", "integrations/specsmd/src/git/migrate/migrate-intent.test.ts::migration of v1 intent blocks > git-block-migration#AC-2 a block with base_branch main keeps main as target_branch, not the project target_branch"] }
  "git-block-migration#AC-3": { tests: ["integrations/specsmd/src/git/migrate/migrate-bolt.test.ts::migration of v1 bolt blocks > git-block-migration#AC-3 a v1 block whose integrated_commit equals the historical integrate bolt merge becomes schema, provider, branch, worktree and base_commit, and the rest of bolt.md is byte-identical", "integrations/specsmd/src/git/migrate/migrate-bolt.test.ts::migration of v1 bolt blocks > git-block-migration#AC-3 a v1 block that also holds work_branch loses work_branch and integrated_commit and keeps the other keys", "integrations/specsmd/src/git/migrate/migrate-bolt.test.ts::migration of v1 bolt blocks > git-block-migration#AC-3 a work_branch key outside the block (shape of stability-scope-docs-e4146226) is part of the rest of the file and stays byte-identical", "integrations/specsmd/src/git/migrate/migrate-bolt.test.ts::migration of v1 bolt blocks > git-block-migration#AC-3 a v2 block with a leftover integrated_commit equal to the trailer merge (shape of git-model-integration-44ef99e2) loses integrated_commit and keeps the rest byte-identical", "integrations/specsmd/src/git/migrate/migrate-bolt.test.ts::migration of v1 bolt blocks > git-block-migration#AC-3 a v1 block whose integrated_commit equals a trailer merge without the historical branch is migrated the same way"] }
  "git-block-migration#AC-4": { tests: ["integrations/specsmd/src/git/migrate/migrate-legacy.test.ts::intents and bolts without a git block > git-block-migration#AC-4 a complete intent without a git block gets schema, topic_branch null, the project target_branch and topic_worktree null; the rest of requirements.md is byte-identical", "integrations/specsmd/src/git/migrate/migrate-legacy.test.ts::intents and bolts without a git block > git-block-migration#AC-4 an intent without a git block in status units-defined gets the same null block", "integrations/specsmd/src/git/migrate/migrate-legacy.test.ts::intents and bolts without a git block > git-block-migration#AC-4 a complete bolt without a git block gets schema with provider, branch, worktree and base_commit null; the rest of bolt.md is byte-identical", "integrations/specsmd/src/git/migrate/migrate-legacy.test.ts::intents and bolts without a git block > git-block-migration#AC-4 a planned bolt that was never started and an in-progress bolt without a block get no block and stay byte-identical"] }
  "git-block-migration#AC-5": { tests: ["integrations/specsmd/src/git/migrate/migrate-refusals.test.ts::the integration check of the migration > git-block-migration#AC-5 a recorded integrated_commit that differs from the historical integrate bolt merge exits 3 naming the bolt and writes nothing", "integrations/specsmd/src/git/migrate/migrate-refusals.test.ts::the integration check of the migration > git-block-migration#AC-5 a recorded integrated_commit without any integration derivable from git exits 3 naming the bolt and writes nothing", "integrations/specsmd/src/git/migrate/migrate-refusals.test.ts::the integration check of the migration > git-block-migration#AC-5 a recorded old work branch of a complete bolt that exists locally and is not an ancestor of HEAD exits 3 naming the branch and writes nothing", "integrations/specsmd/src/git/migrate/migrate-refusals.test.ts::the integration check of the migration > git-block-migration#AC-5 a recorded old work branch that is an ancestor of HEAD does not refuse the migration", "integrations/specsmd/src/git/migrate/migrate-refusals.test.ts::the integration check of the migration > git-block-migration#AC-5 two bolts with a wrong integrated_commit and an unmerged old work branch are all listed in one refusal and nothing is written", "integrations/specsmd/src/git/migrate/migrate-refusals.test.ts::the integration check of the migration > git-block-migration#AC-5 the dry run refuses a wrong integrated_commit with exit 3 as well"] }
  "git-block-migration#AC-6": { tests: ["integrations/specsmd/src/git/migrate/migrate-dry-run.test.ts::a second migration > git-block-migration#AC-6 migrate on a migrated and committed tree exits 0 with 0 files changed and every file is byte-identical", "integrations/specsmd/src/git/migrate/migrate-dry-run.test.ts::a second migration > git-block-migration#AC-6 migrate on a migrated tree whose result is not committed yet exits 0 with 0 files changed and every file is byte-identical", "integrations/specsmd/src/git/migrate/migrate-dry-run.test.ts::a second migration > git-block-migration#AC-6 migrate --dry-run on a migrated tree lists no file"] }
  "git-block-migration#AC-7": { tests: ["integrations/specsmd/src/git/migrate/migrate-status.test.ts::status after the migration of a tree with the shapes of this repository > git-block-migration#AC-7 after migrate, status exits 0 without warnings, reports each bolt once, every complete bolt as integrated with its integrate bolt merge and no entry with state legacy"], manual: "The real-data part (this repository after git-model-integration-44ef99e2: migrate and status on the topic branch, 80 bolts of the earlier intents, each complete bolt integrated with its integrate bolt merge) needs the live memory bank and history, which this bolt must not rewrite; checked by a dry run and migrate + status on a temporary clone of the repository, counts quoted at CP-C. The fixture part is automated." }
  "git-block-migration#AC-8": { tests: ["integrations/specsmd/src/git/migrate/migrate-refusals.test.ts::uncommitted files to migrate > git-block-migration#AC-8 a modified requirements.md that would change exits 3 naming it and writes nothing", "integrations/specsmd/src/git/migrate/migrate-refusals.test.ts::uncommitted files to migrate > git-block-migration#AC-8 a staged bolt.md and an untracked bolt.md that would change exit 3 naming both and write nothing", "integrations/specsmd/src/git/migrate/migrate-refusals.test.ts::uncommitted files to migrate > git-block-migration#AC-8 an uncommitted change to a memory-bank file that does not change does not stop the migration"] }
  "git-block-migration#EC-1": { tests: ["integrations/specsmd/src/git/migrate/migrate-dry-run.test.ts::a v2 block with unknown keys > git-block-migration#EC-1 a v2 block with an unknown key is left unchanged by migrate and reported as a warning naming the file in the dry run", "integrations/specsmd/src/git/migrate/migrate-dry-run.test.ts::a v2 block with unknown keys > git-block-migration#EC-1 a bolt.md with a v2 block and an unknown key is left unchanged and warned about in the dry run"] }
  "git-block-migration#EC-2": { tests: ["integrations/specsmd/src/git/migrate/migrate-intent.test.ts::edge cases of the intent block migration > git-block-migration#EC-2 a block with base_branch set to an empty string gets the project target_branch", "integrations/specsmd/src/git/migrate/migrate-intent.test.ts::edge cases of the intent block migration > git-block-migration#EC-2 a block with base_branch without a value gets the project target_branch"] }
  "git-block-migration#EC-3": { tests: ["integrations/specsmd/src/git/migrate/migrate-refusals.test.ts::records that cannot be migrated > git-block-migration#EC-3 a bolt.md whose frontmatter cannot be parsed exits 3 naming the file and writes nothing", "integrations/specsmd/src/git/migrate/migrate-refusals.test.ts::records that cannot be migrated > git-block-migration#EC-3 a requirements.md whose frontmatter cannot be parsed exits 3 naming the file and writes nothing"] }
  "git-block-migration#EC-4": { tests: ["integrations/specsmd/src/git/migrate/migrate-refusals.test.ts::records that cannot be migrated > git-block-migration#EC-4 a bolt.md that is a symbolic link exits 3 naming the file, writes nothing and leaves the link target unchanged"] }
  "git-block-migration#EC-5": { tests: ["integrations/specsmd/src/git/migrate/migrate-legacy.test.ts::complete bolts without an integration > git-block-migration#EC-5 a complete bolt without a block and without any derivable integration is migrated and listed as not integrated", "integrations/specsmd/src/git/migrate/migrate-legacy.test.ts::complete bolts without an integration > git-block-migration#EC-5 a complete bolt with a v1 block whose integrated_commit is null and without any derivable integration is migrated and listed as not integrated", "integrations/specsmd/src/git/migrate/migrate-legacy.test.ts::complete bolts without an integration > git-block-migration#EC-5 a complete bolt with a historical integrate bolt merge is not listed as not integrated"] }
  "git-block-migration#EC-6": { tests: ["integrations/specsmd/src/git/migrate/migrate-intent.test.ts::edge cases of the intent block migration > git-block-migration#EC-6 the intent of the current topic branch (v1 block with inception_branch null) is migrated like the others"] }
  "legacy-path-removal#AC-1": { tests: ["integrations/specsmd/src/git/commands/legacy-intent-refusal.test.ts::commands on an intent without a git block > legacy-path-removal#AC-1 status --intent exits 3 with the instruction to run aidlc-git migrate", "integrations/specsmd/src/git/commands/legacy-intent-refusal.test.ts::commands on an intent without a git block > legacy-path-removal#AC-1 bolt start exits 3 with the instruction to run aidlc-git migrate and creates nothing", "integrations/specsmd/src/git/commands/legacy-intent-refusal.test.ts::commands on an intent without a git block > legacy-path-removal#AC-1 integrate exits 3 with the instruction to run aidlc-git migrate and merges nothing", "integrations/specsmd/src/git/commands/legacy-intent-refusal.test.ts::commands on an intent without a git block > legacy-path-removal#AC-1 commit of the inception stage exits 3 with the instruction to run aidlc-git migrate and commits nothing", "integrations/specsmd/src/git/commands/legacy-intent-refusal.test.ts::commands on an intent without a git block > legacy-path-removal#AC-1 sync exits 3 with the instruction to run aidlc-git migrate and merges nothing", "integrations/specsmd/src/git/commands/legacy-intent-refusal.test.ts::commands on an intent without a git block > legacy-path-removal#AC-1 pr prepare exits 3 with the instruction to run aidlc-git migrate and writes no file", "integrations/specsmd/src/git/commands/legacy-intent-refusal.test.ts::commands on an intent without a git block > legacy-path-removal#AC-1 intent finish exits 3 with the instruction to run aidlc-git migrate and writes no file"] }
  "legacy-path-removal#AC-2": { tests: ["integrations/specsmd/src/git/commands/legacy-intent-refusal.test.ts::commands on an intent with a block that is not of schema aidlc-git-state/v2 > legacy-path-removal#AC-2 status --intent exits 3 with the instruction for a v1 block with base_branch, a v1 block with inception_branch, v2 keys without the marker and another schema", "integrations/specsmd/src/git/commands/legacy-intent-refusal.test.ts::commands on an intent with a block that is not of schema aidlc-git-state/v2 > legacy-path-removal#AC-2 bolt start exits 3 with the instruction for every unmigrated block and creates nothing", "integrations/specsmd/src/git/commands/legacy-intent-refusal.test.ts::commands on an intent with a block that is not of schema aidlc-git-state/v2 > legacy-path-removal#AC-2 integrate exits 3 with the instruction for every unmigrated block and merges nothing", "integrations/specsmd/src/git/commands/legacy-intent-refusal.test.ts::commands on an intent with a block that is not of schema aidlc-git-state/v2 > legacy-path-removal#AC-2 commit of the inception stage exits 3 with the instruction for every unmigrated block and commits nothing", "integrations/specsmd/src/git/commands/legacy-intent-refusal.test.ts::commands on an intent with a block that is not of schema aidlc-git-state/v2 > legacy-path-removal#AC-2 sync exits 3 with the instruction for every unmigrated block and merges nothing", "integrations/specsmd/src/git/commands/legacy-intent-refusal.test.ts::commands on an intent with a block that is not of schema aidlc-git-state/v2 > legacy-path-removal#AC-2 pr prepare exits 3 with the instruction for every unmigrated block and writes no file", "integrations/specsmd/src/git/commands/legacy-intent-refusal.test.ts::commands on an intent with a block that is not of schema aidlc-git-state/v2 > legacy-path-removal#AC-2 intent finish exits 3 with the instruction for every unmigrated block and writes no file"] }
  "legacy-path-removal#AC-3": { tests: ["integrations/specsmd/src/git/finish/checks-legacy-bolt.test.ts::intent finish and a complete bolt without a git block > legacy-path-removal#AC-3 intent finish --no-fetch exits 3 with a failure of check bolt naming the bolt and aidlc-git migrate", "integrations/specsmd/src/git/finish/checks-legacy-bolt.test.ts::intent finish and a complete bolt without a git block > legacy-path-removal#AC-3 the bolt checks report the complete bolt without a block as a failure and not as a warning"] }
  "legacy-path-removal#AC-4": { tests: ["integrations/specsmd/src/git/commands/status-no-legacy.test.ts::status reports no legacy entries > legacy-path-removal#AC-4 the status result of migrated intents has no legacy field of an intent and no bolt or topic in state legacy", "integrations/specsmd/src/git/commands/status-no-legacy.test.ts::status reports no legacy entries > legacy-path-removal#AC-4 no production source of src/git holds the text \"legacy bolt\"", "integrations/specsmd/src/git/commands/status-no-legacy.test.ts::status reports no legacy entries > legacy-path-removal#AC-4 the result types of status have no legacy state value and no legacy field of IntentEntry"] }
  "legacy-path-removal#AC-5": { tests: ["integrations/specsmd/src/hook/git-rules-old-work-branch.test.ts::creating an old work branch > legacy-path-removal#AC-5 git switch -c with an old work name is denied and the message names bolt/<bolt-id>", "integrations/specsmd/src/hook/git-rules-old-work-branch.test.ts::creating an old work branch > legacy-path-removal#AC-5 git switch -C, git switch --create, git checkout -b and git checkout -B with an old work name are denied", "integrations/specsmd/src/hook/git-rules-old-work-branch.test.ts::creating an old work branch > legacy-path-removal#AC-5 git branch <name> and git worktree add -b with an old work name are denied", "integrations/specsmd/src/hook/git-rules-old-work-branch.test.ts::creating an old work branch > legacy-path-removal#AC-5 an old stage work name (inception) is denied as well", "integrations/specsmd/src/hook/git-rules-old-work-branch.test.ts::creating an old work branch > legacy-path-removal#AC-5 creating an old work name is denied on a protected branch as well"] }
  "legacy-path-removal#AC-6": { tests: ["integrations/specsmd/src/git/commands/legacy-id-accepted.test.ts::legacy ids after the migration > legacy-path-removal#AC-6 after migrate the finished intent verification-agents and its bolt verification-core are accepted by status --intent and the bolt is integrated", "integrations/specsmd/src/git/commands/legacy-id-accepted.test.ts::legacy ids after the migration > legacy-path-removal#AC-6 after migrate the open intent model-selection is accepted by status --intent and by bolt start of its planned bolt model-resolution-cli"] }
  "legacy-path-removal#AC-7": { tests: [], manual: "The criterion is the full npm run check of integrations/specsmd (build, lint, typecheck, format, full suite); its evidence is the green gate report at CP-C, not a single test." }
  "legacy-path-removal#EC-1": { tests: ["integrations/specsmd/src/git/commands/legacy-id-accepted.test.ts::a planned bolt without a git block > legacy-path-removal#EC-1 a planned bolt without a git block keeps no block through migrate and receives a v2 block at bolt start"] }
  "legacy-path-removal#EC-2": { tests: ["integrations/specsmd/src/git/migrate/migrate-status.test.ts::status after the migration of a tree with the shapes of this repository > legacy-path-removal#EC-2 a migrated complete bolt with branch null of a finished intent is integrated in status, derived from its historical merge", "integrations/specsmd/src/git/migrate/migrate-status.test.ts::status after the migration of a tree with the shapes of this repository > legacy-path-removal#EC-2 intent finish accepts a migrated complete bolt with branch null whose integration is derived from its historical merge"] }
  "legacy-path-removal#EC-3": { tests: [], manual: "src/gate/** (the aidlc-gate init fallback to HEAD) is out of scope and not changed by this bolt; the existing gate tests of that fallback run in the green suite and the unchanged files are checked in the diff at CP-C." }
  "legacy-path-removal#EC-4": { tests: ["integrations/specsmd/src/git/commands/status-no-legacy.test.ts::status without --intent and an unmigrated intent > legacy-path-removal#EC-4 status without --intent exits 3 naming the intent without a git block and reports no other intent", "integrations/specsmd/src/git/commands/status-no-legacy.test.ts::status without --intent and an unmigrated intent > legacy-path-removal#EC-4 status without --intent exits 3 naming an intent with a v1 block"] }
  "f-5e3d88dd1043": { tests: ["integrations/specsmd/src/git/migrate/migrate-status.test.ts::the target of a migrated hotfix intent > f-5e3d88dd1043 configurable-target-branch#AC-6 a migrated hotfix intent with the old base_branch main reports its topic state against origin/main"] }
  "f-f2956cc39b06": { tests: ["integrations/specsmd/src/git/commands/start-legacy-unreadable.test.ts::session bolt start and unreadable records without the intent hash > f-f2956cc39b06 session-bolt-on-topic#AC-5 an unparsable record of the bolt core-other (no hash) of a hashed intent refuses the session bolt with exit 3 naming the file", "integrations/specsmd/src/git/commands/start-legacy-unreadable.test.ts::session bolt start and unreadable records without the intent hash > f-f2956cc39b06 session-bolt-on-topic#AC-5 an unparsable record of a bolt without a hash of an intent without a hash refuses the session bolt with exit 3 naming the file"] }
  "f-1b791c22b805": { tests: ["integrations/specsmd/src/git/state/verify-loop-legacy.test.ts::sync and broken records without the intent hash > f-1b791c22b805 f-a14bd50653ee upstream-sync-policy#AC-3 sync of an intent without a hash with an unparsable bolt.md and an active state.json exits 3 naming the file and merges nothing"] }
  "f-a14bd50653ee": { tests: ["integrations/specsmd/src/git/state/verify-loop-legacy.test.ts::sync and broken records without the intent hash > f-1b791c22b805 f-a14bd50653ee upstream-sync-policy#AC-3 sync of an intent without a hash with an unparsable bolt.md and an active state.json exits 3 naming the file and merges nothing", "integrations/specsmd/src/git/state/verify-loop-legacy.test.ts::sync and broken records without the intent hash > f-a14bd50653ee upstream-sync-policy#AC-3 sync of a hashed intent with an unparsable bolt.md of a bolt id without a hash and an active state.json exits 3 naming the file", "integrations/specsmd/src/git/state/verify-loop-legacy.test.ts::sync and broken records without the intent hash > f-a14bd50653ee upstream-sync-policy#AC-3 sync of a hashed intent with a bolt directory of the intent hash whose bolt.md is missing next to an active state.json exits 3 naming the file", "integrations/specsmd/src/git/state/verify-loop-legacy.test.ts::sync and broken records without the intent hash > f-a14bd50653ee upstream-sync-policy#AC-3 sync of an intent without a hash with a bolt directory whose bolt.md is missing next to an active state.json exits 3 naming the file", "integrations/specsmd/src/git/state/verify-loop-legacy.test.ts::integrate and broken records without the intent hash > f-a14bd50653ee upstream-sync-policy#AC-3 integrate of a complete bolt while a bolt directory of the intent has a state.json in a verify loop and no bolt.md exits 3 naming the file and merges nothing", "integrations/specsmd/src/git/state/verify-loop-legacy.test.ts::integrate and broken records without the intent hash > f-a14bd50653ee upstream-sync-policy#AC-3 integrate of a complete bolt while a bolt id without a hash has an unparsable bolt.md and an active state.json exits 3 naming the file"] }
  "f-11e061bfe38e": { tests: ["integrations/specsmd/src/git/ids/check-old-work-branch.test.ts::id check of a bolt and old work branch names > f-11e061bfe38e an old work branch without a record does not take the bolt id without --intent", "integrations/specsmd/src/git/ids/check-old-work-branch.test.ts::id check of a bolt and old work branch names > f-11e061bfe38e an old work branch without a record does not take the bolt id with --intent of the intent in its name", "integrations/specsmd/src/git/ids/check-old-work-branch.test.ts::id check of a bolt and old work branch names > f-11e061bfe38e aidlc-git id check --kind bolt exits 0 with status free when only an unrecorded old work branch names the bolt segment"] }
properties:
  - { ref: "git-block-migration#AC-1", test: "integrations/specsmd/src/git/migrate/migrate-dry-run.test.ts::properties of the migration > git-block-migration#AC-1 property: for any tree, migrate --dry-run exits 0 or 3 and leaves git status --porcelain and every file unchanged" }
  - { ref: "git-block-migration#AC-6", test: "integrations/specsmd/src/git/migrate/migrate-dry-run.test.ts::properties of the migration > git-block-migration#AC-6 property: for any tree T, migrate(migrate(T)) is byte-identical to migrate(T) and migrate --dry-run on migrate(T) lists no file" }
  - { ref: "git-block-migration#AC-2", test: "integrations/specsmd/src/git/migrate/migrate-intent.test.ts::the migration changes only the bytes of the block > git-block-migration#AC-2 git-block-migration#AC-3 property: for any requirements.md and bolt.md with a git block, the bytes before and after the block are identical after migrate" }
  - { ref: "git-block-migration#AC-3", test: "integrations/specsmd/src/git/migrate/migrate-intent.test.ts::the migration changes only the bytes of the block > git-block-migration#AC-2 git-block-migration#AC-3 property: for any requirements.md and bolt.md with a git block, the bytes before and after the block are identical after migrate" }
  - { ref: "git-block-migration#AC-5", test: "integrations/specsmd/src/git/migrate/migrate-refusals.test.ts::a refused migration writes nothing > git-block-migration#AC-5 git-block-migration#AC-8 git-block-migration#EC-3 git-block-migration#EC-4 property: for any tree on which migrate exits 3, every file of the tree is byte-identical after the run" }
  - { ref: "git-block-migration#AC-8", test: "integrations/specsmd/src/git/migrate/migrate-refusals.test.ts::a refused migration writes nothing > git-block-migration#AC-5 git-block-migration#AC-8 git-block-migration#EC-3 git-block-migration#EC-4 property: for any tree on which migrate exits 3, every file of the tree is byte-identical after the run" }
  - { ref: "git-block-migration#EC-3", test: "integrations/specsmd/src/git/migrate/migrate-refusals.test.ts::a refused migration writes nothing > git-block-migration#AC-5 git-block-migration#AC-8 git-block-migration#EC-3 git-block-migration#EC-4 property: for any tree on which migrate exits 3, every file of the tree is byte-identical after the run" }
  - { ref: "git-block-migration#EC-4", test: "integrations/specsmd/src/git/migrate/migrate-refusals.test.ts::a refused migration writes nothing > git-block-migration#AC-5 git-block-migration#AC-8 git-block-migration#EC-3 git-block-migration#EC-4 property: for any tree on which migrate exits 3, every file of the tree is byte-identical after the run" }
extensions: {}
```

## Properties

- `git-block-migration#AC-2`, `#AC-3`: for any `requirements.md` and `bolt.md` with a `git:` block, `migrate` changes
  only the bytes of the block. Test:
  `migrate-intent.test.ts::the migration changes only the bytes of the block > git-block-migration#AC-2 git-block-migration#AC-3 property: ...`.
  Generator: any subset of extra frontmatter key forms (plain, quoted, list, nested map, flow list); any subset of the
  eight `inception_*`/`operations_*` keys; `work_branch` inside the bolt block or not; the block before or after the
  other keys; three body forms. 12 runs plus a plain example.
- `git-block-migration#AC-1`: for any tree, `migrate --dry-run` exits 0 or 3 and leaves `git status --porcelain` and
  every file unchanged. Test: `migrate-dry-run.test.ts::properties of the migration > git-block-migration#AC-1 property: ...`.
  Generator: the mixed tree minus any subset of its six records, with or without an uncommitted edit and an
  untracked complete bolt.
- `git-block-migration#AC-6`: for any tree T, `migrate(migrate(T))` is byte-identical to `migrate(T)` and a dry run on
  `migrate(T)` lists no file. Test: `migrate-dry-run.test.ts::properties of the migration > git-block-migration#AC-6 property: ...`.
  Generator: the mixed tree minus any subset of its records, with the first result committed or not.
- `git-block-migration#AC-5`, `#AC-8`, `#EC-3`, `#EC-4`: for any tree on which `migrate` exits 3, every file, the
  status and `HEAD` are unchanged. Test: `migrate-refusals.test.ts::a refused migration writes nothing > ... property: ...`.
  Generator: one cause out of {wrong `integrated_commit`, recorded value without integration, unmerged old work branch,
  uncommitted target, unparsable frontmatter, symbolic link}, with or without an extra v1 intent.

## Manual Criteria

- `git-block-migration#AC-7` (real-data part): the repository after `git-model-integration-44ef99e2` must not be
  rewritten by this bolt (`methodology-docs-skills-44ef99e2` and the coordinator run the migration, CP-A D1). Checked
  on a temporary clone of this repository: `aidlc-git migrate --dry-run`, then `migrate` and `status` on the topic
  branch. Counts (80 bolts of the earlier intents, all complete ones `integrated` with their merge, no `legacy`, no
  warning) are quoted at CP-C. The fixture part is the automated test in `migrate-status.test.ts`.
- `legacy-path-removal#AC-7`: `npm run check` (typecheck, lint, format, full suite) is the green gate; its report is the
  evidence at CP-C.
- `legacy-path-removal#EC-3`: `src/gate/**` is out of scope and unchanged. The existing gate tests of the fallback to
  `HEAD` run in the green suite, and the diff at CP-C shows `src/gate/**` untouched.

## Deferred Findings

- `f-5e3d88dd1043` (status ignores the recorded `base_branch` of v1 intent blocks):
  `migrate-status.test.ts::the target of a migrated hotfix intent > f-5e3d88dd1043 ...`. After `migrate`, a hotfix
  intent with the old `base_branch: main` reports its topic `integrated` against `origin/main` while the project
  target is `dev`. Covered together with `git-block-migration#AC-2` (`base_branch` becomes `target_branch`) and
  `legacy-path-removal#AC-2` (unmigrated blocks refused).
- `f-f2956cc39b06` (session exclusivity skips unreadable records without the intent hash): two planned tests in
  `start-legacy-unreadable.test.ts`. A broken record of `core-other` in a hashed intent, and a broken record of an
  unhashed bolt of an unhashed intent, each refuse the session `bolt start` with exit 3 naming the file. Two regression
  tests pin that a record whose id carries an 8-hex hash other than the intent hash is skipped. For an unhashed intent
  every hashed id counts as foreign, following the rule of the plan.
- `f-1b791c22b805`, `f-a14bd50653ee` (the verify-loop scan of `sync` and `integrate` skips such records): in
  `verify-loop-legacy.test.ts`, `sync` of the unhashed intent `model-selection` with a broken `bolt.md` and an active
  `state.json` is refused with exit 3 naming the file; this test is linked to both findings. For `f-a14bd50653ee`, a
  broken record of an unhashed bolt id in a hashed intent, a missing `bolt.md` next to an active `state.json` (hashed
  and unhashed intent) and the same two cases for `integrate` are each refused naming the file, with the topic, bolt
  refs, status and merge state unchanged. A regression test pins that a foreign-hash record is skipped.
- `f-11e061bfe38e` (`id check` reads the intent out of old work branch names): three planned tests in
  `check-old-work-branch.test.ts`. An unrecorded `feature/x--construction--core-naming--alpha-1a2b3c4d` leaves
  `core-naming-1a2b3c4d` free, with and without `--intent`, and the CLI exits 0 with `free`. Regression tests pin the
  other matches: a branch recorded in `git.branch` (work tree or another branch tree) and `bolt/<bolt-id>`.

## Unplanned regression tests

These tests assert behaviour that already holds. They pass at red, are not in the traceability block, are locked with
the other tests and are checked by every green run.

- `integrations/specsmd/src/hook/git-hook-old-work-branch.test.ts::the repository git hooks on an existing old work branch > regression legacy-path-removal#AC-5 pre-commit accepts a commit on an existing old work branch`
- `integrations/specsmd/src/hook/git-hook-old-work-branch.test.ts::the repository git hooks on an existing old work branch > regression legacy-path-removal#AC-5 commit-msg accepts a conforming message on an existing old work branch`
- `integrations/specsmd/src/hook/git-hook-old-work-branch.test.ts::the repository git hooks on an existing old work branch > regression legacy-path-removal#AC-5 pre-push accepts a new and a fast-forward push of an existing old work branch`
- `integrations/specsmd/src/hook/git-rules-old-work-branch.test.ts::names that stay allowed > regression legacy-path-removal#AC-5 bolt/<bolt-id> and topic names are still allowed by every creation form`
- `integrations/specsmd/src/hook/git-rules-old-work-branch.test.ts::names that stay allowed > regression legacy-path-removal#AC-5 switching to an existing old work branch is not creation and stays allowed`
- `integrations/specsmd/src/git/finish/checks-legacy-bolt.test.ts::intent finish and a complete bolt without a git block > regression legacy-path-removal#AC-3 an incomplete bolt without a block is still reported as not complete`
- `integrations/specsmd/src/git/ids/check-old-work-branch.test.ts::id check of a bolt and old work branch names > regression f-11e061bfe38e an old work branch recorded in git.branch of the bolt.md on another branch takes the bolt id`
- `integrations/specsmd/src/git/ids/check-old-work-branch.test.ts::id check of a bolt and old work branch names > regression f-11e061bfe38e an old work branch recorded in git.branch of the bolt.md of the work tree takes the bolt id`
- `integrations/specsmd/src/git/ids/check-old-work-branch.test.ts::id check of a bolt and old work branch names > regression f-11e061bfe38e bolt/<bolt-id> takes the bolt id`
- `integrations/specsmd/src/git/commands/legacy-id-accepted.test.ts::legacy ids with a v2 block > regression legacy-path-removal#AC-6 status --intent, session bolt start and intent finish accept the unhashed intent verification-agents with a v2 block`
- `integrations/specsmd/src/git/commands/start-legacy-unreadable.test.ts::session bolt start and unreadable records without the intent hash > regression f-f2956cc39b06 session-bolt-on-topic#AC-5 for an intent without a hash an unparsable record of a hashed bolt id belongs to another intent and is skipped`
- `integrations/specsmd/src/git/commands/start-legacy-unreadable.test.ts::session bolt start and unreadable records without the intent hash > regression f-f2956cc39b06 session-bolt-on-topic#AC-5 an unparsable record whose id ends with the hash of another intent is skipped and the session bolt of the hashed intent starts`
- `integrations/specsmd/src/git/state/verify-loop-legacy.test.ts::sync and broken records without the intent hash > regression f-a14bd50653ee upstream-sync-policy#AC-3 an unparsable bolt.md with the hash of another intent and an active state.json is skipped and sync merges the target`

## Updated existing tests

These existing tests asserted behaviour that this bolt removes, or wrote intent blocks that it no longer accepts. They
are not planned tests and are checked by the green run. Tests marked "fails until implemented" assert the new
behaviour and fail against the current code; all others pass against the current code and against the new behaviour.

- `src/git/test-helpers.ts`: `makeWorkEnv` and `makeDeliveryEnv` write the v2 intent block (`schema`, `topic_branch`,
  `target_branch: dev`, `topic_worktree`, `provider`) instead of the v1 block (`base_branch`, `inception_*`,
  `operations_branch`). The inception worktree and branch of `makeWorkEnv` stay. Every test built on these fixtures
  (commit, integrate, status, finish, pr, publish, release, hotfix, the hook wrapper integration) now runs on v2 blocks.
- `commands/start.test.ts`: the fixture block becomes v2; the EC-2 test now expects the instruction
  `... has no git block of schema aidlc-git-state/v2; run aidlc-git migrate` instead of a "legacy" message (fails until
  implemented).
- `commands/start-findings.test.ts`, `commands/status-findings.test.ts`, `commands/status-merge-findings.test.ts`,
  `commands/provider-record-findings.test.ts`, `commands/integrate.test.ts` (EC-3 recorded topic worktree),
  `commands/publish.test.ts` (EC-3 protected source), `commands/hardening-integrate.test.ts` (record left only in the
  inception worktree), `commands/commit.test.ts` (EC-6 edited `requirements.md`): the inline v1 intent blocks become
  v2 blocks with the same values. The header comment of `provider-record-findings.test.ts` is updated accordingly.
- `commands/commit-topic.test.ts`: remove-stage-branches EC-3 ("a block that still holds `inception_branch` commits the
  inception stage") now expects exit 3 with the migrate instruction and nothing committed (fails until implemented).
- `commands/finish.test.ts`: finish-intent-gate EC-3 (legacy bolt listed in warnings) now expects exit 3 with one
  problem naming the bolt and `aidlc-git migrate` (fails until implemented). EC-7 (legacy intent) now expects the
  migrate instruction (fails until implemented). Removed, because a v1 block is now refused: EC-4 "a recorded stage
  with its integrated commit passes"; "remove-stage-branches a recorded inception branch without an integrated commit
  no longer blocks intent finish"; "remove-stage-branches an operations integrated commit that is not an ancestor of
  HEAD no longer blocks intent finish". Unused imports dropped.
- `commands/status.test.ts`: the fixture block becomes v2. The legacy intent `verification-agents` becomes a migrated
  intent (`topic_branch: null`, `target_branch: dev`, `topic_worktree: null`) with one complete bolt whose block holds
  only nulls. AC-1 and EC-1 assert no `legacy` property (fail until implemented). AC-3 ("an intent without a git block
  is reported as legacy") is rewritten: the migrated intent has `topic: null`, no `legacy` property, and its bolt
  without an integration is `missing` with `branch: null` (fails until implemented).
- `commands/hardening-status.test.ts` (EC-23), `commands/status-findings-sources.test.ts` (AC-1 uncommitted record):
  `legacy` is `false` becomes no `legacy` property (fail until implemented).
- `ids/check.test.ts`: check-id-uniqueness AC-2 "a bolt is taken by a work branch whose bolt segment and intent match"
  becomes "...taken by the work branch recorded in git.branch of its bolt.md, not by the parts of the branch name".
  The unrecorded branch is not reported; after the record is committed on another branch it is (fails until
  implemented).
- `ids/check-findings.test.ts`: both tests now find the work branch through the `bolt.md` committed on that branch
  that records it, and assert that the branch of another intent with the same segment is not reported. They pass
  against the current code and against the new matcher.
- `ids/check-worktrees-findings.test.ts`: in the follow-up-worktrees AC-3 tests the positive control `OWN` is now
  `bolt/core-naming-1a2b3c4d` instead of the unrecorded old work branch (passes against both).
- `hook/git-rules.test.ts`: branch-name-and-force-push-guard AC-2 "work branch names are allowed" becomes "old work
  branch names are denied by the branch-name rule". The AC-2 property now expects `branch-name` for kind `work` as for
  `invalid`. Both fail until implemented.

Not changed: `test/vendored-git-wiring-*.test.ts` write intent blocks without a schema, but they drive the skill
scripts against a fake `aidlc-git`, so the removal does not affect them. `state/git-state.test.ts` tests the block
writer, not the schema. `src/hook/bash-rules.ts`, the hook types, `src/gate`, `src/autonomy`, `src/run`, `src/models`
and `src/metrics` are untouched.

## Notes for the implementer

- `legacy-path-removal#AC-4` asks that `grep -rn "legacy bolt" integrations/specsmd/src/git` finds nothing outside test
  files. Besides `finish/checks.ts:157`, the comment at `src/git/ids/ids.ts:145` ("legacy bolts keep the full id")
  matches. The plan lists `ids.ts` as unchanged and it is not in `owned_paths`, so rewording that comment needs a CP
  decision (for example "bolts of legacy intents keep the full id"). The source-scan test follows the literal criterion.
- `work_branch` is a top-level frontmatter key in 74 `bolt.md` files of this repository and appears in no `git:` block.
  The tests read AC-3 literally: `work_branch` inside the block is removed, and a top-level `work_branch` is part of
  "the rest of the file" and stays byte-identical (`src/metrics` reads it).
- `integrated_commit: null` counts as "no old `integrated_commit`" (EC-5): it is listed as not integrated and not
  refused.
- `commit` is tested in its intent-stage form (`--stage inception`), which reads the intent block. A bolt-stage commit
  of an unmigrated intent is not covered by AC-1/AC-2.
- JSON fields asserted for `migrate`: `result.dry_run`, `result.files[] {path, kind, removed, added}` (key lists
  compared as sorted sets), `result.not_integrated`, `result.warnings`, `result.changed`. Text asserted: one line per
  changed file containing its path and every removed and added key, `not integrated: <bolt-id>`, `<n> files would
  change`, `0 files changed`. Refusals: exit 3 and every named bolt, branch or file appears on stdout or stderr.
- For a block with no prior keys, `added` lists the new block keys: `schema, topic_branch, target_branch,
  topic_worktree` for an intent and `schema, provider, branch, worktree, base_commit` for a bolt.

## Extensions

None yet (fix loop not started).
