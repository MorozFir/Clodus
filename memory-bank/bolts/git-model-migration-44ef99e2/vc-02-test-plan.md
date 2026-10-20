---
stage: test
bolt: git-model-migration-44ef99e2
created: 2026-10-20T15:30:00Z
---

# Test Plan - git-model

## Scope Change

The first loop of this bolt planned the command `aidlc-git migrate` and 86 tests for it and for the legacy removal
(archived with the loop in `verification.aborted-20261020T134910Z`). The command was dropped (human decision,
2026-10-20): the conversion of the `git:` blocks is the one-off script
`memory-bank/bolts/git-model-migration-44ef99e2/scripts/convert-git-blocks.mjs`, which has no locked tests. This test
plan replaces the one of the first loop:

- the six test files of `src/git/migrate/` and their fixture module are deleted; the directory no longer exists;
- the tests of `legacy-path-removal#EC-2` and `f-5e3d88dd1043` moved to `src/git/commands/status-converted-blocks.test.ts`,
  and `src/git/commands/legacy-id-accepted.test.ts` was rewritten; both write the v2 blocks that the conversion
  produces directly instead of running `migrate`;
- the refusal strings no longer name a command: `#AC-1`/`#AC-2` expect
  `intent <intent-id> has no git block of schema aidlc-git-state/v2; convert its git block to schema aidlc-git-state/v2`
  and `#AC-3` expects `bolt <bolt-id> has no git block; convert it to schema aidlc-git-state/v2`;
- the criteria of git-block-migration are manual (checked at CP-C on fixtures and a temporary clone).

## Summary

Ten test files hold 43 planned tests: 42 example tests and 1 property test (2 property links). They cover the 8
automated criteria of legacy-path-removal (AC-1 to AC-6, EC-2, EC-4) and the 5 deferred findings. Three criteria of
legacy-path-removal are manual (AC-7, EC-1, EC-3) and all 14 criteria of git-block-migration are manual. 15 more tests
pin behaviour that already holds (see "Unplanned regression tests"); they pass at red and are not in the traceability
block.

The legacy-path criteria drive the existing commands (`status`, `bolt start`, `integrate`, `commit`, `sync`,
`pr prepare`, `intent finish`, `id check`, the Bash guard) in process through `runGitCli` on temporary repositories
with a bare remote, so a missing behaviour fails as an assertion; no stub is needed. The converted records are written
in the shapes that the conversion of this repository gives: an intent that had no block gets
`{schema, topic_branch: null, target_branch, topic_worktree: null}`, a complete bolt that had no block gets
`{schema, provider: null, branch: null, worktree: null, base_commit: null}`, a v1 intent block keeps its topic and gets
`target_branch` from its old `base_branch`; the bolts of old intents are integrated by historical
`merge(<intent>): integrate bolt <bolt-id>` merges without trailers, and their `bolt.md` files keep a top-level
`work_branch`.

Every planned test was run against the base code (the tree of `d13d122`): each fails with vitest `AssertionError`
(class `assertion`); none fails on a build, import, timeout or sentinel error. The fixtures were also checked against
a throwaway prototype of the new behaviour (the production files of the first loop, `e72e313`, without the migrate
module and with the new refusal strings), kept only in the scratchpad and never in the worktree: every planned,
regression and updated test of the changed files passed against it.

## Tests

- `integrations/specsmd/src/git/commands/legacy-intent-refusal.test.ts` - legacy-path-removal AC-1 and AC-2: one test
  per command (`status --intent`, `bolt start`, `integrate`, `commit --stage inception`, `sync`, `pr prepare`,
  `intent finish`) for an intent without a block, and one per command for four unconverted blocks (v1 with
  `base_branch`, v1 with `inception_branch` and providers, the v2 keys without the marker, `schema:
  aidlc-git-state/v1`). Each asserts exit 3, the exact instruction and that no ref, worktree or file changed. The
  property test of AC-1/AC-2 lives here.
- `integrations/specsmd/src/git/finish/checks-legacy-bolt.test.ts` - legacy-path-removal AC-3 (CLI failure of check
  `bolt` with the exact instruction; `checkBolts` reports a failure and no warning).
- `integrations/specsmd/src/git/commands/status-no-legacy.test.ts` - legacy-path-removal AC-4 (runtime JSON and text,
  source scan for "legacy bolt", status result types), EC-4 (intent without a block, intent with a v1 block; exit 3
  with the instruction naming that intent and no result).
- `integrations/specsmd/src/hook/git-rules-old-work-branch.test.ts` - legacy-path-removal AC-5, Bash guard part: every
  creation form of an old work name is denied naming `bolt/<bolt-id>`, on a topic and on a protected branch.
- `integrations/specsmd/src/hook/git-hook-old-work-branch.test.ts` - legacy-path-removal AC-5, repository hook part:
  regression only.
- `integrations/specsmd/src/git/commands/legacy-id-accepted.test.ts` - legacy-path-removal AC-6: the finished intent
  `verification-agents` and the open intent `model-selection` (status `units-defined`) with converted blocks are
  accepted by `status` and `status --intent`, and their complete bolts are integrated by their historical merges.
  Regression tests for EC-1 and for an unhashed intent with a v2 block.
- `integrations/specsmd/src/git/commands/status-converted-blocks.test.ts` - legacy-path-removal EC-2 (a converted bolt
  with `branch: null` of a finished intent without a topic branch is `integrated` with its merge, alone and in a tree
  with a converted v1 intent whose topic branch is absent locally and a trailer merge of the current intent),
  f-5e3d88dd1043; regression test for `intent finish` (EC-2).
- `integrations/specsmd/src/git/commands/start-legacy-unreadable.test.ts` - f-f2956cc39b06.
- `integrations/specsmd/src/git/state/verify-loop-legacy.test.ts` - f-1b791c22b805, f-a14bd50653ee (`sync` and
  `integrate`).
- `integrations/specsmd/src/git/ids/check-old-work-branch.test.ts` - f-11e061bfe38e.

Fixtures: the builders of converted records moved into `integrations/specsmd/src/git/test-helpers.ts` (section
"Records in the shapes of this project after the conversion"): `makeHistoryRepo` (repository with `origin/dev` and
`origin/main`, checked out on `feature/parallelisation`, configurable project `target_branch`), `historicalMerge`,
`oldWorkBranchName`, `intentFileOf`, `historyIntentMd`, `historyBoltMd`, `convertedIntentBlock` and
`CONVERTED_BOLT_BLOCK`. The file is excluded from the build and from coverage by name.

## Stubs

None. `stub_files` of the plan is empty: every planned test drives an existing command, and `tsc --noEmit`, eslint and
prettier pass on the test tree against the base code.

## Traceability

The gates read exactly one fenced block with the info string `yaml aidlc-traceability` from this file, so keep a
single block and keep its keys unchanged. Test ids are `<file>::<full test name>`. The deferred findings are keyed by
their finding id under `criteria`, so their tests belong to the red set of stage 2 (no fix-loop epoch).

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "git-block-migration#AC-1": { tests: [], manual: "one-off script, no locked tests; checked at CP-C on fixtures and a temporary clone" }
  "git-block-migration#AC-2": { tests: [], manual: "one-off script, no locked tests; checked at CP-C on fixtures and a temporary clone" }
  "git-block-migration#AC-3": { tests: [], manual: "one-off script, no locked tests; checked at CP-C on fixtures and a temporary clone" }
  "git-block-migration#AC-4": { tests: [], manual: "one-off script, no locked tests; checked at CP-C on fixtures and a temporary clone" }
  "git-block-migration#AC-5": { tests: [], manual: "one-off script, no locked tests; checked at CP-C on fixtures and a temporary clone" }
  "git-block-migration#AC-6": { tests: [], manual: "one-off script, no locked tests; checked at CP-C on fixtures and a temporary clone" }
  "git-block-migration#AC-7": { tests: [], manual: "one-off script, no locked tests; checked at CP-C on fixtures and a temporary clone" }
  "git-block-migration#AC-8": { tests: [], manual: "one-off script, no locked tests; checked at CP-C on fixtures and a temporary clone" }
  "git-block-migration#EC-1": { tests: [], manual: "one-off script, no locked tests; checked at CP-C on fixtures and a temporary clone" }
  "git-block-migration#EC-2": { tests: [], manual: "one-off script, no locked tests; checked at CP-C on fixtures and a temporary clone" }
  "git-block-migration#EC-3": { tests: [], manual: "one-off script, no locked tests; checked at CP-C on fixtures and a temporary clone" }
  "git-block-migration#EC-4": { tests: [], manual: "one-off script, no locked tests; checked at CP-C on fixtures and a temporary clone" }
  "git-block-migration#EC-5": { tests: [], manual: "one-off script, no locked tests; checked at CP-C on fixtures and a temporary clone" }
  "git-block-migration#EC-6": { tests: [], manual: "one-off script, no locked tests; checked at CP-C on fixtures and a temporary clone" }
  "legacy-path-removal#AC-1": { tests: ["integrations/specsmd/src/git/commands/legacy-intent-refusal.test.ts::commands on an intent without a git block > legacy-path-removal#AC-1 status --intent exits 3 with the instruction to convert its git block", "integrations/specsmd/src/git/commands/legacy-intent-refusal.test.ts::commands on an intent without a git block > legacy-path-removal#AC-1 bolt start exits 3 with the instruction to convert its git block and creates nothing", "integrations/specsmd/src/git/commands/legacy-intent-refusal.test.ts::commands on an intent without a git block > legacy-path-removal#AC-1 integrate exits 3 with the instruction to convert its git block and merges nothing", "integrations/specsmd/src/git/commands/legacy-intent-refusal.test.ts::commands on an intent without a git block > legacy-path-removal#AC-1 commit of the inception stage exits 3 with the instruction to convert its git block and commits nothing", "integrations/specsmd/src/git/commands/legacy-intent-refusal.test.ts::commands on an intent without a git block > legacy-path-removal#AC-1 sync exits 3 with the instruction to convert its git block and merges nothing", "integrations/specsmd/src/git/commands/legacy-intent-refusal.test.ts::commands on an intent without a git block > legacy-path-removal#AC-1 pr prepare exits 3 with the instruction to convert its git block and writes no file", "integrations/specsmd/src/git/commands/legacy-intent-refusal.test.ts::commands on an intent without a git block > legacy-path-removal#AC-1 intent finish exits 3 with the instruction to convert its git block and writes no file"] }
  "legacy-path-removal#AC-2": { tests: ["integrations/specsmd/src/git/commands/legacy-intent-refusal.test.ts::commands on an intent with a block that is not of schema aidlc-git-state/v2 > legacy-path-removal#AC-2 status --intent exits 3 with the instruction for a v1 block with base_branch, a v1 block with inception_branch, v2 keys without the marker and another schema", "integrations/specsmd/src/git/commands/legacy-intent-refusal.test.ts::commands on an intent with a block that is not of schema aidlc-git-state/v2 > legacy-path-removal#AC-2 bolt start exits 3 with the instruction for every unconverted block and creates nothing", "integrations/specsmd/src/git/commands/legacy-intent-refusal.test.ts::commands on an intent with a block that is not of schema aidlc-git-state/v2 > legacy-path-removal#AC-2 integrate exits 3 with the instruction for every unconverted block and merges nothing", "integrations/specsmd/src/git/commands/legacy-intent-refusal.test.ts::commands on an intent with a block that is not of schema aidlc-git-state/v2 > legacy-path-removal#AC-2 commit of the inception stage exits 3 with the instruction for every unconverted block and commits nothing", "integrations/specsmd/src/git/commands/legacy-intent-refusal.test.ts::commands on an intent with a block that is not of schema aidlc-git-state/v2 > legacy-path-removal#AC-2 sync exits 3 with the instruction for every unconverted block and merges nothing", "integrations/specsmd/src/git/commands/legacy-intent-refusal.test.ts::commands on an intent with a block that is not of schema aidlc-git-state/v2 > legacy-path-removal#AC-2 pr prepare exits 3 with the instruction for every unconverted block and writes no file", "integrations/specsmd/src/git/commands/legacy-intent-refusal.test.ts::commands on an intent with a block that is not of schema aidlc-git-state/v2 > legacy-path-removal#AC-2 intent finish exits 3 with the instruction for every unconverted block and writes no file"] }
  "legacy-path-removal#AC-3": { tests: ["integrations/specsmd/src/git/finish/checks-legacy-bolt.test.ts::intent finish and a complete bolt without a git block > legacy-path-removal#AC-3 intent finish --no-fetch exits 3 with a failure of check bolt naming the bolt and the instruction to convert it to schema aidlc-git-state/v2", "integrations/specsmd/src/git/finish/checks-legacy-bolt.test.ts::intent finish and a complete bolt without a git block > legacy-path-removal#AC-3 the bolt checks report the complete bolt without a block as a failure and not as a warning"] }
  "legacy-path-removal#AC-4": { tests: ["integrations/specsmd/src/git/commands/status-no-legacy.test.ts::status reports no legacy entries > legacy-path-removal#AC-4 the status result of converted intents has no legacy field of an intent and no bolt or topic in state legacy", "integrations/specsmd/src/git/commands/status-no-legacy.test.ts::status reports no legacy entries > legacy-path-removal#AC-4 no production source of src/git holds the text \"legacy bolt\"", "integrations/specsmd/src/git/commands/status-no-legacy.test.ts::status reports no legacy entries > legacy-path-removal#AC-4 the result types of status have no legacy state value and no legacy field of IntentEntry"] }
  "legacy-path-removal#AC-5": { tests: ["integrations/specsmd/src/hook/git-rules-old-work-branch.test.ts::creating an old work branch > legacy-path-removal#AC-5 git switch -c with an old work name is denied and the message names bolt/<bolt-id>", "integrations/specsmd/src/hook/git-rules-old-work-branch.test.ts::creating an old work branch > legacy-path-removal#AC-5 git switch -C, git switch --create, git checkout -b and git checkout -B with an old work name are denied", "integrations/specsmd/src/hook/git-rules-old-work-branch.test.ts::creating an old work branch > legacy-path-removal#AC-5 git branch <name> and git worktree add -b with an old work name are denied", "integrations/specsmd/src/hook/git-rules-old-work-branch.test.ts::creating an old work branch > legacy-path-removal#AC-5 an old stage work name (inception) is denied as well", "integrations/specsmd/src/hook/git-rules-old-work-branch.test.ts::creating an old work branch > legacy-path-removal#AC-5 creating an old work name is denied on a protected branch as well"] }
  "legacy-path-removal#AC-6": { tests: ["integrations/specsmd/src/git/commands/legacy-id-accepted.test.ts::legacy ids with converted records > legacy-path-removal#AC-6 the finished intent verification-agents with a converted block is accepted by status --intent and its bolt verification-core is integrated by its historical merge", "integrations/specsmd/src/git/commands/legacy-id-accepted.test.ts::legacy ids with converted records > legacy-path-removal#AC-6 the intent model-selection in status units-defined with a converted block is accepted by status and status --intent, and its complete bolts are integrated by their historical merges"] }
  "legacy-path-removal#AC-7": { tests: [], manual: "The criterion is the full npm run check of integrations/specsmd (build, lint, typecheck, format, full suite); its evidence is the green gate report at CP-C, not a single test." }
  "legacy-path-removal#EC-1": { tests: [], manual: "bolt start already accepts a planned bolt without a git block and writes a v2 block at start; this bolt does not change that path, so a test of it passes against the base code and cannot be a planned red test. It is pinned by the locked regression test integrations/specsmd/src/git/commands/legacy-id-accepted.test.ts::a planned bolt without a git block > regression legacy-path-removal#EC-1 a planned bolt without a git block is accepted by bolt start and receives a v2 block, checked by every green run; that the conversion script gives a planned bolt no block is checked at CP-C with git-block-migration#AC-4." }
  "legacy-path-removal#EC-2": { tests: ["integrations/specsmd/src/git/commands/status-converted-blocks.test.ts::status on converted records of finished intents > legacy-path-removal#EC-2 a converted complete bolt with branch null of a finished intent without a topic branch is integrated in status, derived from its historical merge", "integrations/specsmd/src/git/commands/status-converted-blocks.test.ts::status on converted records of finished intents > legacy-path-removal#EC-2 status without --intent on converted records reports each complete bolt once as integrated with its own merge, including the bolts with branch null of a finished intent without a topic branch"] }
  "legacy-path-removal#EC-3": { tests: [], manual: "src/gate/** (the aidlc-gate init fallback to HEAD) is out of scope and not changed by this bolt; the existing gate tests of that fallback run in the green suite and the unchanged files are checked in the diff at CP-C." }
  "legacy-path-removal#EC-4": { tests: ["integrations/specsmd/src/git/commands/status-no-legacy.test.ts::status without --intent and an unconverted intent > legacy-path-removal#EC-4 status without --intent exits 3 naming the intent without a git block and reports no other intent", "integrations/specsmd/src/git/commands/status-no-legacy.test.ts::status without --intent and an unconverted intent > legacy-path-removal#EC-4 status without --intent exits 3 naming an intent with a v1 block"] }
  "f-5e3d88dd1043": { tests: ["integrations/specsmd/src/git/commands/status-converted-blocks.test.ts::the target of a hotfix intent > f-5e3d88dd1043 configurable-target-branch#AC-6 a hotfix intent with the old base_branch main is refused until its block is converted, and the converted block with target_branch main reports its topic against origin/main"] }
  "f-f2956cc39b06": { tests: ["integrations/specsmd/src/git/commands/start-legacy-unreadable.test.ts::session bolt start and unreadable records without the intent hash > f-f2956cc39b06 session-bolt-on-topic#AC-5 an unparsable record of the bolt core-other (no hash) of a hashed intent refuses the session bolt with exit 3 naming the file", "integrations/specsmd/src/git/commands/start-legacy-unreadable.test.ts::session bolt start and unreadable records without the intent hash > f-f2956cc39b06 session-bolt-on-topic#AC-5 an unparsable record of a bolt without a hash of an intent without a hash refuses the session bolt with exit 3 naming the file"] }
  "f-1b791c22b805": { tests: ["integrations/specsmd/src/git/state/verify-loop-legacy.test.ts::sync and broken records without the intent hash > f-1b791c22b805 f-a14bd50653ee upstream-sync-policy#AC-3 sync of an intent without a hash with an unparsable bolt.md and an active state.json exits 3 naming the file and merges nothing"] }
  "f-a14bd50653ee": { tests: ["integrations/specsmd/src/git/state/verify-loop-legacy.test.ts::sync and broken records without the intent hash > f-1b791c22b805 f-a14bd50653ee upstream-sync-policy#AC-3 sync of an intent without a hash with an unparsable bolt.md and an active state.json exits 3 naming the file and merges nothing", "integrations/specsmd/src/git/state/verify-loop-legacy.test.ts::sync and broken records without the intent hash > f-a14bd50653ee upstream-sync-policy#AC-3 sync of a hashed intent with an unparsable bolt.md of a bolt id without a hash and an active state.json exits 3 naming the file", "integrations/specsmd/src/git/state/verify-loop-legacy.test.ts::sync and broken records without the intent hash > f-a14bd50653ee upstream-sync-policy#AC-3 sync of a hashed intent with a bolt directory of the intent hash whose bolt.md is missing next to an active state.json exits 3 naming the file", "integrations/specsmd/src/git/state/verify-loop-legacy.test.ts::sync and broken records without the intent hash > f-a14bd50653ee upstream-sync-policy#AC-3 sync of an intent without a hash with a bolt directory whose bolt.md is missing next to an active state.json exits 3 naming the file", "integrations/specsmd/src/git/state/verify-loop-legacy.test.ts::integrate and broken records without the intent hash > f-a14bd50653ee upstream-sync-policy#AC-3 integrate of a complete bolt while a bolt directory of the intent has a state.json in a verify loop and no bolt.md exits 3 naming the file and merges nothing", "integrations/specsmd/src/git/state/verify-loop-legacy.test.ts::integrate and broken records without the intent hash > f-a14bd50653ee upstream-sync-policy#AC-3 integrate of a complete bolt while a bolt id without a hash has an unparsable bolt.md and an active state.json exits 3 naming the file"] }
  "f-11e061bfe38e": { tests: ["integrations/specsmd/src/git/ids/check-old-work-branch.test.ts::id check of a bolt and old work branch names > f-11e061bfe38e an old work branch without a record does not take the bolt id without --intent", "integrations/specsmd/src/git/ids/check-old-work-branch.test.ts::id check of a bolt and old work branch names > f-11e061bfe38e an old work branch without a record does not take the bolt id with --intent of the intent in its name", "integrations/specsmd/src/git/ids/check-old-work-branch.test.ts::id check of a bolt and old work branch names > f-11e061bfe38e aidlc-git id check --kind bolt exits 0 with status free when only an unrecorded old work branch names the bolt segment"] }
properties:
  - { ref: "legacy-path-removal#AC-1", test: "integrations/specsmd/src/git/commands/legacy-intent-refusal.test.ts::properties of the refusal > legacy-path-removal#AC-1 legacy-path-removal#AC-2 property: for any intent block that is missing or lacks schema aidlc-git-state/v2, every command that reads it exits 3 with the instruction and leaves refs, worktrees and files unchanged" }
  - { ref: "legacy-path-removal#AC-2", test: "integrations/specsmd/src/git/commands/legacy-intent-refusal.test.ts::properties of the refusal > legacy-path-removal#AC-1 legacy-path-removal#AC-2 property: for any intent block that is missing or lacks schema aidlc-git-state/v2, every command that reads it exits 3 with the instruction and leaves refs, worktrees and files unchanged" }
extensions: {}
```

## Properties

- `legacy-path-removal#AC-1`, `#AC-2`: for any intent block that is missing or lacks `schema: aidlc-git-state/v2`,
  every command that reads it exits 3 with the instruction and leaves refs, worktrees and files unchanged. Test:
  `legacy-intent-refusal.test.ts::properties of the refusal > legacy-path-removal#AC-1 legacy-path-removal#AC-2 property: ...`.
  Generator: no block, or any subset of the nine block keys found in the intents of this project (`topic_branch`,
  `base_branch`, `target_branch`, `topic_worktree`, `inception_branch`, `inception_worktree`, `operations_branch`,
  `provider`, `inception_provider`) with `schema` absent, `aidlc-git-state/v1`, `aidlc-git-state/v3`, empty or `v2`;
  one of the seven commands. A plain example first, then 10 runs.

## Manual Criteria

- `git-block-migration#AC-1` to `#AC-8`, `#EC-1` to `#EC-6`: the conversion is a one-off script in the bolt directory
  with no locked tests. It is checked at CP-C on fixture repositories built from the record shapes of the first loop
  (scratchpad) and on a temporary clone of this repository (dry run, conversion, second run, `aidlc-git status`); the
  outputs are quoted in `vc-04-verification-report.md`.
- `legacy-path-removal#AC-7`: `npm run check` (build, lint, typecheck, format, full suite) is the green gate; its
  report is the evidence at CP-C.
- `legacy-path-removal#EC-1`: `bolt start` already accepts a planned bolt without a block and writes a v2 block at
  start, and this bolt does not change that path; a test of it passes against the base code, so it cannot be a planned
  red test. It is pinned by the locked regression test
  `legacy-id-accepted.test.ts::a planned bolt without a git block > regression legacy-path-removal#EC-1 ...`, which
  every green run checks; that the script gives a planned bolt no block is checked at CP-C with
  `git-block-migration#AC-4`.
- `legacy-path-removal#EC-3`: `src/gate/**` is out of scope and unchanged. The existing gate tests of the fallback to
  `HEAD` run in the green suite, and the diff at CP-C shows `src/gate/**` untouched.

## Deferred Findings

- `f-5e3d88dd1043` (status ignores the recorded `base_branch` of v1 intent blocks):
  `status-converted-blocks.test.ts::the target of a hotfix intent > f-5e3d88dd1043 ...`. With the project target `dev`,
  a hotfix intent whose v1 block has `base_branch: main` is refused by `status --intent` with exit 3 and the
  instruction (the trigger of the finding: before, it was compared with `origin/dev`); after its block is converted
  (`target_branch: main`), its topic is `integrated` against `origin/main`. Covered together with
  `legacy-path-removal#AC-2`.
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
- `integrations/specsmd/src/git/commands/legacy-id-accepted.test.ts::a planned bolt without a git block > regression legacy-path-removal#EC-1 a planned bolt without a git block is accepted by bolt start and receives a v2 block`
- `integrations/specsmd/src/git/commands/legacy-id-accepted.test.ts::legacy ids with a v2 block > regression legacy-path-removal#AC-6 status --intent, session bolt start and intent finish accept the unhashed intent verification-agents with a v2 block`
- `integrations/specsmd/src/git/commands/start-legacy-unreadable.test.ts::session bolt start and unreadable records without the intent hash > regression f-f2956cc39b06 session-bolt-on-topic#AC-5 for an intent without a hash an unparsable record of a hashed bolt id belongs to another intent and is skipped`
- `integrations/specsmd/src/git/commands/start-legacy-unreadable.test.ts::session bolt start and unreadable records without the intent hash > regression f-f2956cc39b06 session-bolt-on-topic#AC-5 an unparsable record whose id ends with the hash of another intent is skipped and the session bolt of the hashed intent starts`
- `integrations/specsmd/src/git/commands/status-converted-blocks.test.ts::intent finish on converted records > regression legacy-path-removal#EC-2 intent finish accepts a converted complete bolt with branch null of the intent of the topic branch whose integration is derived from its historical merge`
- `integrations/specsmd/src/git/ids/check-old-work-branch.test.ts::id check of a bolt and old work branch names > regression f-11e061bfe38e an old work branch recorded in git.branch of the bolt.md on another branch takes the bolt id`
- `integrations/specsmd/src/git/ids/check-old-work-branch.test.ts::id check of a bolt and old work branch names > regression f-11e061bfe38e an old work branch recorded in git.branch of the bolt.md of the work tree takes the bolt id`
- `integrations/specsmd/src/git/ids/check-old-work-branch.test.ts::id check of a bolt and old work branch names > regression f-11e061bfe38e bolt/<bolt-id> takes the bolt id`
- `integrations/specsmd/src/git/state/verify-loop-legacy.test.ts::sync and broken records without the intent hash > regression f-a14bd50653ee upstream-sync-policy#AC-3 an unparsable bolt.md with the hash of another intent and an active state.json is skipped and sync merges the target`

## Updated existing tests

Deleted (the command they tested no longer exists): `src/git/migrate/migrate-bolt.test.ts`,
`migrate-dry-run.test.ts`, `migrate-intent.test.ts`, `migrate-legacy.test.ts`, `migrate-refusals.test.ts`,
`migrate-status.test.ts` and `src/git/migrate/test-helpers.ts`. The kept tests of `migrate-status.test.ts`
(`legacy-path-removal#EC-2`, `f-5e3d88dd1043`) are rewritten in `src/git/commands/status-converted-blocks.test.ts`;
its `git-block-migration#AC-7` fixture test is dropped (manual now).

Changed in this loop (refusal strings and wording; they are not planned tests and are checked by the green run;
"fails until implemented" means the test asserts the new behaviour and fails against the base code):

- `commands/start.test.ts` (start-stage-and-bolt-branches EC-2), `commands/commit-topic.test.ts`
  (remove-stage-branches#EC-3), `commands/finish.test.ts` (finish-intent-gate EC-3 and EC-7): the expected refusal is
  the new instruction of `#AC-1`/`#AC-3` instead of "...; run aidlc-git migrate", and the test names say "the
  instruction to convert its git block" / "the instruction to convert it" (fail until implemented).
- `commands/status.test.ts`: wording only ("converted" instead of "migrated" in a comment and in the name of
  report-git-status AC-3).

Carried over from the first loop (already in the tree, unchanged here):

- `src/git/test-helpers.ts`: `makeWorkEnv` and `makeDeliveryEnv` write the v2 intent block (`schema`, `topic_branch`,
  `target_branch: dev`, `topic_worktree`, `provider`) instead of the v1 block. Every test built on these fixtures now
  runs on v2 blocks.
- `commands/start-findings.test.ts`, `commands/status-findings.test.ts`, `commands/status-merge-findings.test.ts`,
  `commands/provider-record-findings.test.ts`, `commands/integrate.test.ts`, `commands/publish.test.ts`,
  `commands/hardening-integrate.test.ts`, `commands/commit.test.ts`: inline v1 intent blocks became v2 blocks with the
  same values.
- `commands/finish.test.ts`: tests that relied on a v1 block being accepted were removed (EC-4 "a recorded stage with
  its integrated commit passes" and two remove-stage-branches tests).
- `commands/status.test.ts`: the legacy intent `verification-agents` is a converted intent (`topic_branch: null`)
  with one complete bolt whose block holds only nulls; AC-1, EC-1 and AC-3 assert no `legacy` property (fail until
  implemented).
- `commands/hardening-status.test.ts` (EC-23), `commands/status-findings-sources.test.ts` (AC-1 uncommitted record):
  no `legacy` property (fail until implemented).
- `ids/check.test.ts`, `ids/check-findings.test.ts`, `ids/check-worktrees-findings.test.ts`: a bolt is taken by the
  work branch recorded in `git.branch` of its `bolt.md` or by `bolt/<bolt-id>`, not by the parts of a branch name.
- `hook/git-rules.test.ts`: old work branch names are denied by the branch-name rule; the AC-2 property expects
  `branch-name` for kind `work` (fail until implemented).

Not changed: `test/vendored-git-wiring-*.test.ts` write intent blocks without a schema, but they drive the skill
scripts against a fake `aidlc-git`, so the removal does not affect them. `state/git-state.test.ts` tests the block
writer, not the schema.

## Notes for the implementer

- The refusal strings are exact: `intent <intent-id> has no git block of schema aidlc-git-state/v2; convert its git
  block to schema aidlc-git-state/v2` (every command that reads an intent block, and `status` with and without
  `--intent`) and `bolt <bolt-id> has no git block; convert it to schema aidlc-git-state/v2` (failure of check `bolt`
  of `intent finish`). No source names `aidlc-git migrate` any more.
- `legacy-path-removal#AC-4` asks that `grep -rn "legacy bolt" integrations/specsmd/src/git` finds nothing outside test
  files. Besides `finish/checks.ts`, the comment at `src/git/ids/ids.ts:145` ("legacy bolts keep the full id") matches;
  the source-scan test follows the literal criterion (D5 of the first loop: reword it).
- An intent block with `topic_branch: null` must read the integrations of its bolts from the history of `HEAD`
  (`#AC-6`, `#EC-2`); the base code reports such bolts as `missing`.
- `commit` is tested in its intent-stage form (`--stage inception`), which reads the intent block. A bolt-stage commit
  of an unconverted intent is not covered by AC-1/AC-2.
- The conversion script is not under `test_globs` or `production_globs`; nothing in the locked tests imports it.

## Extensions

None yet (fix loop not started).
