---
stage: plan
bolt: git-model-migration-44ef99e2
created: 2026-10-20T12:28:00Z
---

# Plan - git-model

## Objective

Deliver `aidlc-git migrate [--dry-run]`: one idempotent command that rewrites, in the current work tree only and
without committing, every `git:` block of `memory-bank/intents/*/requirements.md` and `memory-bank/bolts/*/bolt.md` to
schema `aidlc-git-state/v2`, gives a block to legacy intents and to complete bolts without one, checks every recorded
`integrated_commit` against the integration derived from git (trailer or historical subject `integrate bolt <id>`, CP3
decision 8; no field is written) and refuses unmerged old work branches. Then remove the legacy code path: an intent
without a v2 block is refused with the instruction to run `aidlc-git migrate`, `status` has no `legacy` state,
`intent finish` fails on a complete bolt without a block, and the Bash guard denies creating old long work branches
while commit/push on existing ones stay accepted (CP3 decision 12). Stories: git-block-migration, legacy-path-removal.
Deferred findings handled here: f-5e3d88dd1043, f-f2956cc39b06 (from git-model-branches), f-11e061bfe38e,
f-1b791c22b805, f-a14bd50653ee (from git-model-integration).

The command is implemented and tested on fixtures only; it is not run on this repository's `memory-bank` in this bolt
(task brief: `methodology-docs-skills-44ef99e2` runs it). The acceptance on real data is a dry run on a temporary
clone (see `git-block-migration#AC-7`).

## Criteria

Criteria are copied verbatim from the stories; edge cases are `<story>#EC-<n>` in table order.

### git-block-migration

- `git-block-migration#AC-1`: **Given** a fixture repository with old blocks in `memory-bank/intents/*/requirements.md` and `memory-bank/bolts/*/bolt.md`, **When** `aidlc-git migrate --dry-run` runs, **Then** it exits 0, prints for each file that would change the keys removed and added, and `git status --porcelain` is empty afterwards
- `git-block-migration#AC-2`: **Given** a `requirements.md` block with `topic_branch`, `base_branch`, `topic_worktree`, `provider` and any of `inception_branch`, `inception_worktree`, `inception_provider`, `inception_integrated_commit`, `operations_branch`, `operations_worktree`, `operations_provider`, `operations_integrated_commit`, **When** `aidlc-git migrate` runs, **Then** the block is `{schema: aidlc-git-state/v2, topic_branch, target_branch: <old base_branch>, topic_worktree, provider}` (keys absent before stay absent) and the other frontmatter keys and the body are byte-identical
- `git-block-migration#AC-3`: **Given** a `bolt.md` block with `provider`, `branch`, `worktree`, `base_commit`, `integrated_commit` and optionally `work_branch`, **When** `migrate` runs, **Then** the block is `{schema: aidlc-git-state/v2, provider, branch, worktree, base_commit}` and the rest of the file is byte-identical
- `git-block-migration#AC-4`: **Given** an intent `requirements.md` or a `bolt.md` with `status: complete` that has no `git:` block, **When** `migrate` runs, **Then** the intent gets `{schema: aidlc-git-state/v2, topic_branch: null, target_branch: <project target_branch>, topic_worktree: null}` and the bolt gets `{schema: aidlc-git-state/v2, provider: null, branch: null, worktree: null, base_commit: null}`; a planned bolt that was never started gets no block
- `git-block-migration#AC-5`: **Given** a bolt whose old `integrated_commit` differs from the integration commit derived from git (trailer or historical `merge(<intent-id>): integrate bolt <bolt-id>` subject reachable from `HEAD`), or a recorded old work branch that exists locally and is not an ancestor of `HEAD`, **When** `migrate` runs, **Then** it exits 3 listing each such bolt or branch, and no file is written
- `git-block-migration#AC-6`: **Given** a migrated tree, **When** `migrate` runs again, **Then** it exits 0 with "0 files changed" and every file is byte-identical; **When** `migrate --dry-run` runs, **Then** it lists no file
- `git-block-migration#AC-7`: **Given** this repository after `git-model-integration-44ef99e2` is integrated, **When** `aidlc-git migrate` and then `aidlc-git status` run on the topic branch, **Then** `status` exits 0 without warnings and reports each of the 80 bolts of the earlier intents once, every bolt with `status: complete` as `integrated` with `merge_commit` equal to its `integrate bolt <bolt-id>` merge, and no entry with state `legacy`
- `git-block-migration#AC-8`: **Given** `memory-bank` files with uncommitted changes among the files to migrate, **When** `migrate` runs without `--dry-run`, **Then** it exits 3 naming them and writes nothing
- `git-block-migration#EC-1`: Block already `aidlc-git-state/v2` with extra unknown keys -> Left unchanged; reported as a warning in the dry run
- `git-block-migration#EC-2`: `requirements.md` with a block but an empty `base_branch` -> `target_branch` set to the project `target_branch`
- `git-block-migration#EC-3`: Frontmatter that cannot be parsed -> Exit 3 naming the file; nothing written
- `git-block-migration#EC-4`: `bolt.md` is a symbolic link -> Exit 3 naming the file; nothing written
- `git-block-migration#EC-5`: Complete bolt with no derivable integration and no old `integrated_commit` -> Migrated; listed in the output as "not integrated"
- `git-block-migration#EC-6`: Intent of the current topic branch (this intent, v1 block with `inception_branch: null`) -> Migrated like the others

### legacy-path-removal

- `legacy-path-removal#AC-1`: **Given** an intent `requirements.md` without a `git:` block, **When** `aidlc-git status --intent <intent-id>`, `bolt start`, `integrate`, `commit`, `sync`, `pr prepare` or `intent finish` runs for it, **Then** each exits 3 with "intent <intent-id> has no git block of schema aidlc-git-state/v2; run aidlc-git migrate"
- `legacy-path-removal#AC-2`: **Given** an intent block without `schema: aidlc-git-state/v2` (for example with `inception_branch` or `base_branch`), **When** the same commands run, **Then** each exits 3 with the same instruction
- `legacy-path-removal#AC-3`: **Given** a `bolt.md` with `status: complete` and no `git:` block, **When** `intent finish <intent-id> --no-fetch` runs, **Then** it exits 3 with a failure of check `bolt` naming the bolt and `aidlc-git migrate`, not a warning
- `legacy-path-removal#AC-4`: **Given** the TypeScript sources, **When** `npm run typecheck` runs, **Then** it passes and the `status` result types have no `legacy` state value and no `legacy` field of `IntentEntry`, and `grep -rn "legacy bolt" integrations/specsmd/src/git` finds no match outside test files
- `legacy-path-removal#AC-5`: **Given** the Bash guard, **When** a hook input creates a branch with an old work name (`git switch -c feature/x--construction--a-b--i-12345678`), **Then** it is denied and the message names `bolt/<bolt-id>`; **When** a commit or push runs on an existing old-form branch, **Then** the repository git hook still accepts it
- `legacy-path-removal#AC-6`: **Given** legacy intent ids without a hash (for example `verification-agents`), **When** any command uses them, **Then** they are accepted as before (id format is not part of this removal)
- `legacy-path-removal#AC-7`: **Given** the full test suite of `integrations/specsmd`, **When** `npm run check` runs, **Then** it passes with the tests of the removed paths deleted or rewritten to the new behavior
- `legacy-path-removal#EC-1`: Planned bolt (never started) without a `git:` block -> Accepted by `bolt start`; it receives a block at start
- `legacy-path-removal#EC-2`: Complete bolt of a finished intent with `branch: null` after migration -> Accepted; integration derived from git
- `legacy-path-removal#EC-3`: `aidlc-gate init` for a bolt without `git.base_commit` -> Unchanged (gate fallback stays, see out of scope)
- `legacy-path-removal#EC-4`: `status` without `--intent` and one unmigrated intent -> Exit 3 naming that intent; other intents are not reported partially

### Deferred findings

- `f-5e3d88dd1043` (git-model-branches): `status` reads only `target_branch` of the block, so an old hotfix intent with
  `base_branch: main` was compared with the project target -> resolved by the migration (`base_branch` becomes
  `target_branch`, `#AC-2`) and by refusing unmigrated blocks (`legacy-path-removal#AC-2`); one regression test: a
  migrated hotfix intent with old `base_branch: main` reports its topic state against `<remote>/main`.
- `f-f2956cc39b06` (git-model-branches): `assertNoActiveSession` (`src/git/commands/start.ts`) skips an unreadable
  record unless its id carries the intent hash, so every unreadable record of a legacy unhashed intent is skipped ->
  a record that cannot be read is skipped only when its bolt id positively belongs to another intent (it ends with an
  8-hex hash that differs from the intent hash); otherwise `bolt start` refuses (exit 3) naming the file.
- `f-1b791c22b805`, `f-a14bd50653ee` (git-model-integration): `intentBolts` (`src/git/state/verify-loop.ts`) has the
  same gap for `sync` and `integrate` -> the same "foreign only" rule, and a bolt directory whose `bolt.md` is missing
  while its `verification/state.json` exists is refused (exit 3 naming the file) unless the id is foreign.
- `f-11e061bfe38e` (git-model-integration, rule R1): the matcher of `id check` (`src/git/ids/check.ts` `matcherOf`)
  slices the intent id out of old-form work branch names -> the old-form matching is removed: a bolt id matches
  `bolt/<bolt-id>`, a branch recorded in `git.branch` of its `bolt.md` (work tree or tree of any ref), and, for plain
  ids, a branch segment equal to the id; no part of a branch name is read as an id. Existing old work branches stay
  covered through their recorded `git.branch` (every bolt started on an old branch records it in its block).

## Scope

Profile: `ts`

- `production_globs`: profile default `integrations/specsmd/src/**/*.ts`. Files expected to change:
  - owned (`owned_paths` of `bolt.md`): `src/git/migrate/**` (new: plan and apply of the migration),
    `src/git/commands/migrate.ts` (new: command spec), `src/git/cli.ts` (register `migrate`),
    `src/git/commands/status.ts` (no `legacy` state/field, unmigrated intent refused, `topic_branch: null` reads `HEAD`
    history), `src/git/commands/start-context.ts` (`readIntentGit` validates the schema marker),
    `src/git/commands/integrate-resolve.ts` (worktree fallback accepts only v2 records), `src/git/commands/start.ts`
    (f-f2956cc39b06; `intent start` on an unmigrated block), `src/git/commands/topic-file.ts`, `commit.ts`, `sync.ts`,
    `publish.ts`, `pr.ts`, `finish.ts` only where the shared reader does not already give the message,
    `src/git/finish/checks.ts` (legacy bolt warning becomes a `bolt` failure), `src/git/state/verify-loop.ts`
    (f-1b791c22b805, f-a14bd50653ee), `src/git/state/git-state.ts` (schema helpers, key sets of v2)
  - requested extension (CP-A): `src/git/ids/check.ts` (f-11e061bfe38e), `src/hook/git-rules.ts` (`checkBranchName`
    denies creating names of kind `work`, `legacy-path-removal#AC-5`)
  - not changed: `src/hook/bash-rules.ts`, hook types, `src/hook/git-hook.ts` (commit/push acceptance of old-form
    branches stays as is and is only tested), `src/gate/**` (`aidlc-gate init` fallback, `#EC-3`), `src/autonomy/**`,
    `src/run/**`, `src/models/delegate/**`, `src/git/worktree/orca-client.ts`, `src/git/rules/branch-names.ts`
    (classification of `work` names stays; they are still accepted for commit/push), `src/git/ids/ids.ts` (legacy id
    marker stays, `#AC-6`), `src/metrics/**` (see "Constraints and Compatibility"), `.specsmd/**`, `memory-bank/intents/*`
    and `memory-bank/bolts/*` other than this bolt's directory (owned by `methodology-docs-skills-44ef99e2`)
- `test_globs`: profile defaults. New tests in owned test paths; existing tests that assert the removed behaviour
  (`legacy` state and field of `status`, the legacy-bolt warning of `intent finish`, v1 intent blocks accepted by
  `bolt start`/`integrate`/`commit`/`sync`/`pr`/`intent finish`, old-form matching of `id check`) are rewritten to v2
  fixtures or removed by the test author in phase `test-authoring`, never by the implementer. Requested test ownership
  extension: `integrations/specsmd/src/git/**/*.test.ts`, `integrations/specsmd/src/git/test-helpers.ts`,
  `integrations/specsmd/src/hook/git-*.test.ts`, `integrations/specsmd/test/**` (only tests that write v1 intent
  blocks or assert the legacy path), `integrations/specsmd/testdata/git-model-migration-44ef99e2/**` (already owned).
- `stub_files`: `integrations/specsmd/src/git/migrate/migrate.ts` (exports `planMigration` and `applyMigration`
  raising `NotImplementedError`), `integrations/specsmd/src/git/commands/migrate.ts` (exports `createMigrateCommand`
  whose `run` raises `NotImplementedError`), `integrations/specsmd/src/git/cli.ts` (the registration line only), so
  the tests drive `aidlc-git migrate` through `runGitCli` (`src/git/test-helpers.ts`) and fail as `not-implemented`.
  Legacy-path criteria drive existing commands, so a missing behaviour fails as an assertion.
- Public interfaces touched:
  - `aidlc-git migrate [--dry-run]` (new): result `{dry_run, files: [{path, kind: intent|bolt, removed: [keys],
    added: [keys]}], not_integrated: [bolt ids], warnings: [text], changed: <n>}`; text: one line per file
    `<path>: removed <keys>; added <keys>`, the lines `not integrated: <bolt-id>`, and the summary `<n> files changed`
    (dry run: `<n> files would change`); exit 3 with the list of refusals (integration mismatch, unmerged old work
    branch, unparsable frontmatter, symbolic link, uncommitted files) and nothing written
  - `readIntentGit` and every command that reads an intent block (`bolt start`, `integrate`, `commit`, `sync`,
    `pr prepare`, `intent finish`, `publish`, `release`, `hotfix`, `status --intent`): exit 3 with
    `intent <intent-id> has no git block of schema aidlc-git-state/v2; run aidlc-git migrate`
  - `aidlc-git status`: `State` without `legacy`, `IntentEntry` without `legacy`; refuses (exit 3) an unmigrated
    intent; an intent with `topic_branch: null` reads integrations from the history of `HEAD`
  - `aidlc-git intent finish`: complete bolt without a block is a failure of check `bolt`
  - `aidlc-git id check --kind bolt`: no old-form branch matching by name parts
  - Bash guard (`branch-name` rule): creating a branch of kind `work` is denied with a message naming `bolt/<bolt-id>`

## Planned Traceability

Test files (all under `integrations/specsmd/src/`); the test author may split or rename them within the test globs.
Fixture repositories are built in temporary directories by `src/git/test-helpers.ts` (with a bare remote); static
fixture files, if any, go to `integrations/specsmd/testdata/git-model-migration-44ef99e2/`.

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `git-block-migration#AC-1`, `#AC-6` | `git/migrate/migrate-dry-run.test.ts` | output lines per file with removed/added keys; `git status --porcelain` empty after the dry run; second run "0 files changed", byte-identical tree, dry run lists no file |
| `git-block-migration#AC-2`, `#EC-2`, `#EC-6` | `git/migrate/migrate-intent.test.ts` | one fixture per key set: all stage keys (shape of `gate-stability-scope-e4146226`), no `topic_worktree` (shape of `git-workflow-87d7fac1`), `inception_branch: null` (shape of this intent), empty `base_branch`; byte comparison of the rest of the file |
| `git-block-migration#AC-3` | `git/migrate/migrate-bolt.test.ts` | with and without `work_branch`; `integrated_commit` equal to the historical merge and to a trailer merge |
| `git-block-migration#AC-4`, `#EC-5` | `git/migrate/migrate-legacy.test.ts` | intent without block (status `complete` and `units-defined`), complete bolt without block, planned bolt untouched, complete bolt without any integration listed "not integrated" |
| `git-block-migration#AC-5`, `#AC-8`, `#EC-3`, `#EC-4` | `git/migrate/migrate-refusals.test.ts` | mismatching `integrated_commit`, missing derived integration with a recorded value, unmerged local old work branch, uncommitted target file, unparsable frontmatter, symbolic link; each asserts exit 3, the listed names and an unchanged tree |
| `git-block-migration#EC-1` | `git/migrate/migrate-dry-run.test.ts` :: v2 block with unknown keys | unchanged, warning in the dry run |
| `git-block-migration#AC-7` | `git/migrate/migrate-status.test.ts` + manual | fixture with the shapes of this repository (v1 intent blocks, intents without blocks, v1 bolt blocks with `integrated_commit`, bolts without blocks, historical `integrate bolt` merges without trailers, one trailer merge, topic branches absent locally): `migrate` then `status` exits 0, no warnings, each bolt once, complete bolts `integrated` with the merge commit, no `legacy`; manual part: dry run and `migrate` + `status` on a temporary clone of this repository, counts quoted at CP-C |
| `legacy-path-removal#AC-1`, `#AC-2` | `git/commands/legacy-intent-refusal.test.ts` | parameterised over `status --intent`, `bolt start`, `integrate`, `commit`, `sync`, `pr prepare`, `intent finish` × {no block, v1 block with `base_branch`, v1 block with `inception_branch`}; exact message |
| `legacy-path-removal#AC-3` | `git/finish/checks-legacy-bolt.test.ts` | failure of check `bolt` naming the bolt and `aidlc-git migrate`; no warning |
| `legacy-path-removal#AC-4` | `git/commands/status-no-legacy.test.ts` | runtime: status JSON entries have no `legacy` key and no state `legacy`; source scan of `src/git/**/*.ts` without `*.test.ts` for `legacy bolt` and for the `"legacy"` member of `State`; the type part is checked by the typecheck step of the green gate |
| `legacy-path-removal#AC-5` | `hook/git-rules-old-work-branch.test.ts`, `hook/git-hook-old-work-branch.test.ts` | `git switch -c`, `git checkout -b`, `git branch` with an old work name denied, message names `bolt/<bolt-id>`; `bolt/<id>` and topic names still allowed; repository hook accepts commit and push on an existing old-form branch |
| `legacy-path-removal#AC-6` | `git/commands/legacy-id-accepted.test.ts` | unhashed intent `verification-agents`-style with a v2 block: `status --intent`, `bolt start` of a planned bolt, `intent finish` accept the id |
| `legacy-path-removal#AC-7` | manual (green gate) | `npm run check` = build, lint, typecheck, full suite; evidence is the green gate report at CP-C |
| `legacy-path-removal#EC-1` | `git/commands/legacy-id-accepted.test.ts` :: planned bolt without block starts | block written at start |
| `legacy-path-removal#EC-2` | `git/migrate/migrate-status.test.ts` :: migrated bolt with branch null | `status` integrated, `intent finish` passes the bolt checks |
| `legacy-path-removal#EC-3` | manual | `src/gate/**` is not changed by this bolt; the existing gate tests of the fallback run in the green suite |
| `legacy-path-removal#EC-4` | `git/commands/status-no-legacy.test.ts` :: one unmigrated intent | exit 3 naming that intent; no partial result |
| `f-5e3d88dd1043` | `git/migrate/migrate-status.test.ts` :: hotfix intent base_branch main | topic state against `<remote>/main` after migration |
| `f-f2956cc39b06` | `git/commands/start-legacy-unreadable.test.ts` | unhashed intent, unhashed bolt dir with broken frontmatter -> session `bolt start` exit 3 naming the file; a record ending with another 8-hex hash is skipped |
| `f-1b791c22b805`, `f-a14bd50653ee` | `git/state/verify-loop-legacy.test.ts` | `sync` for an unhashed intent with a broken `bolt.md` and an active `state.json` -> exit 3 naming the file; hashed intent with a missing `bolt.md` next to `state.json` -> exit 3; foreign-hash record skipped |
| `f-11e061bfe38e` | `git/ids/check-old-work-branch.test.ts` | branch `feature/x--construction--core-naming--alpha-1a2b3c4d` not matched for `core-naming-1a2b3c4d` without a record; matched when recorded in `git.branch` of the bolt; `bolt/<id>` matched |

Manual criteria: `git-block-migration#AC-7` (real-data part), `legacy-path-removal#AC-7`, `legacy-path-removal#EC-3`.

## Interpretations (to confirm at CP-A)

1. Files in scope: `memory-bank/intents/*/requirements.md` and `memory-bank/bolts/*/bolt.md` of the work tree of the
   current directory; no other worktree, branch or file (story "Out of Scope"). The command plans every file first and
   writes only when no refusal was found; each file is written atomically through the existing frontmatter writer
   (`writeGitBlock` with `replace`, symlink refusal), which keeps the bytes of every other key and of the body.
2. Key sets of v2: intent `schema, topic_branch, target_branch, topic_worktree, provider`; bolt
   `schema, provider, branch, worktree, base_commit`. Old keys removed: intent `base_branch` (its value becomes
   `target_branch`), `inception_*`, `operations_*`; bolt `integrated_commit`, `work_branch`. The new block lists the
   keys in that order; a key absent before stays absent. An empty or null `base_branch` (or none) gives the project
   `target_branch` of `loadGitConfig` (`#EC-2`).
3. A block that already has `schema: aidlc-git-state/v2` is migrated only when it still holds old keys (for example the
   leftover `integrated_commit` in `git-model-integration-44ef99e2/bolt.md`); a v2 block with keys that belong to
   neither key set is left unchanged and reported as a warning (`#EC-1`). A v2 block with only v2 keys is unchanged.
4. Legacy blocks (`#AC-4`): every intent `requirements.md` without a block gets the null block whatever its `status`
   (the five legacy intents include `model-selection` and `researcher-agent` with `status: units-defined`, and
   `status` must report them, `#AC-7`); a `bolt.md` without a block gets the null block only with `status: complete`;
   bolts in any other status without a block are left unchanged (planned bolts get their block at `bolt start`).
5. Integration check (`#AC-5`): for every bolt whose block holds `integrated_commit`, the derived integration is
   `IntegrationHistory.read(root, "HEAD").find(bolt, intent)`; the recorded value must equal its full commit id,
   otherwise (different commit, or no derived integration) the bolt is listed and the command exits 3. A complete bolt
   with neither a recorded value nor a derived integration is migrated and listed as "not integrated" (`#EC-5`).
6. Old work branch check (`#AC-5`): the `branch` and `work_branch` values of a block being migrated, for a bolt with
   `status: complete`, that exist as `refs/heads/<name>` and are not an ancestor of `HEAD`, are listed and the command
   exits 3. A non-complete bolt with an unmerged recorded branch is an active bolt: migrated, listed as a warning.
   (On the live topic today the only such branch is the old branch of the running `human-interface-autonomy`, whose
   record is not in the topic tree.)
7. `--dry-run` runs every check except the uncommitted-files check (`#AC-8` applies without `--dry-run`) and exits 3 on
   the same refusals; it writes nothing. The uncommitted check is `git status --porcelain` limited to the files that
   would change (modified, staged or untracked).
8. The schema check of `readIntentGit` is `block.schema === "aidlc-git-state/v2"`; no block and any other block give
   the exact message of `legacy-path-removal#AC-1`. `readIntegrationIntent` keeps its worktree fallback, but a
   candidate must pass the same check; when none does, the current-tree message is raised. `intent start` on a
   `requirements.md` whose block is not v2 refuses with the same message (one schema, no silent fallback).
9. `status`: the intent record decides by the block of the first source that holds `requirements.md` (current tree,
   then worktrees, then branch tips); a missing or non-v2 block refuses the whole command (exit 3 naming the intent,
   `#EC-4`). A v2 block with `topic_branch: null` (migrated legacy intent) reads the integration history of `HEAD`
   (`integration-state-from-git#EC-3`); its bolts with `branch: null` are `integrated` when that history has their
   integration, otherwise `missing`. A `bolt.md` with an old v1 block is still read (same keys), because old-tooling
   bolts of this intent that integrate after the migration bring their v1 blocks back until `migrate` is rerun.
10. `intent finish` (`#AC-3`): the failure message is `bolt <bolt-id> has no git block; run aidlc-git migrate`, check
    `bolt`.
11. Bash guard (`#AC-5`): every created name (`git switch -c/-C`, `git checkout -b/-B`, `git branch <name>`,
    `git worktree add -b`) classified `work` is denied:
    `"<name>" is an old work branch name and cannot be created; bolts run on bolt/<bolt-id> (aidlc-git bolt start <bolt-id> --isolated)`.
    `src/hook/git-hook.ts` keeps accepting commit and push on `work` branches; only tests are added.
12. Old-form names built from ids in `status` (`oldWorkBranch`) and `bolt start` (`legacyWorkBranch`) stay: they read
    no id from a name (R1) and still find the old-tooling bolts of this intent that run now. Only the slicing matcher of
    `id check` goes (f-11e061bfe38e).

## Properties

- `git-block-migration#AC-6`: For any tree `T`, `migrate(migrate(T))` SHALL be byte-identical to `migrate(T)`, and
  `migrate --dry-run` on `migrate(T)` SHALL list no file.
- `git-block-migration#AC-2` / `#AC-3`: For any frontmatter document with a `git:` block, `migrate` SHALL change only
  the bytes of that block; the bytes before and after the block are identical.
- `git-block-migration#AC-5` / `#AC-8` / `#EC-3` / `#EC-4`: For any tree on which `migrate` exits 3, every file of the
  tree SHALL be byte-identical after the run.
- `git-block-migration#AC-1`: For any tree, `migrate --dry-run` SHALL leave `git status --porcelain` unchanged.

## Security Surface

- Entry points: CLI flags (`--dry-run`, `--json`), the frontmatter of every `requirements.md` and `bolt.md` of the
  work tree (block keys and values, `status`, `intent`), directory names under `memory-bank/intents` and
  `memory-bank/bolts`, commit subjects and trailers of the `HEAD` history, local branch names recorded in blocks, hook
  input commands that create branches.
- Trust boundaries: recorded values from repository files become git arguments (`rev-parse`, `merge-base
  --is-ancestor`, `status --porcelain -- <paths>`); directory names become file paths that are written; a crafted
  file may be a symbolic link or hold YAML that breaks the parser.
- Sinks: atomic rewrite of `requirements.md` and `bolt.md` (the only writes of the command), git read commands, the
  printed report, hook deny decisions.
- Controls in place: `assertNotSymlink` and atomic temp-file rename in `writeGitBlock`; refs passed as
  `refs/heads/<name>` after `assertRefName`; bolt and intent directory names validated with `assertIdentifier` before
  use; the command never commits, never deletes, never touches other worktrees.

## Loop Budget

- `max_rounds: 3`, `max_extra_rounds: 1` (project defaults kept). Justification: 15 acceptance criteria, 10 edge cases
  and 5 deferred findings across two stories, risk `data-migration` (the command rewrites every intent and bolt record
  of a repository) and a breaking removal on many commands argue for care, but the criteria are precise and testable on
  fixtures, both previous bolts of the unit finished within this budget, and at `autonomous` the coordinator can raise
  it with `aidlc-gate budget` (CP3 decision 3).

## Loop Overrides

none

## Constraints and Compatibility (to decide at CP-A)

1. **Live repository after integration.** Once this bolt's build runs, every `aidlc-git` command that reads the intent
   block of `parallelisation-44ef99e2` (v1 block: `base_branch`, `inception_branch: null`) exits 3 until
   `aidlc-git migrate` has run on that tree (`legacy-path-removal#AC-2`). This affects the topic build after this bolt
   is integrated and rebuilt (integration of the remaining bolts, `bolt start` of later bolts) and the build of this
   bolt worktree after stage 3. The story's technical note "Runs after git-block-migration has been applied to this
   repository in the same bolt" conflicts with the task brief (migration on the repository by
   `methodology-docs-skills-44ef99e2`); this plan follows the task brief.
2. **Commits of this bolt after stage 3**: stage commits use the launcher of the topic worktree build
   (`node /home/morozfir/orca/workspaces/Clodus/feature-parallelisation/integrations/specsmd/dist/bin/aidlc-git.js commit ...`
   run in this worktree), which still reads v1 blocks; `bolt-complete.cjs` can be pointed at it with `AIDLC_GIT_BIN`.
3. **Old-tooling bolts.** Bolts of this intent started with the old tooling (`human-interface-autonomy-44ef99e2`) keep
   their v1 block on their branch; after they integrate, `migrate` is rerun (idempotent) to convert the block.
4. **Metrics.** `src/metrics/git-metrics.ts` reads `inception_branch` / `operations_branch` of intent blocks to
   attribute merges; the migration removes these keys, so `process-metrics-report-44ef99e2` must read the baseline
   from the pre-migration commit or from the `branch-created` rows of the logs (unchanged by the migration). No change
   to `src/metrics/**` in this bolt.
5. The topic branch is never merged into this bolt branch.

## Prior Decisions

`memory-bank/standards/decision-index.md` does not exist. Binding: CP3 decisions 8 and 12; rule R1 of
`git-workflow-87d7fac1` (branch names are built from ids, never parsed into ids); `CLAUDE.md` section 4 (legacy ids
without a hash stay valid).

## CP-A Decisions (2026-10-20T12:31:20Z, approved by Egor Morozov through the coordinator, level autonomous)

1. Plan, loop budget (`max_rounds: 3`, `max_extra_rounds: 1`) and interpretations 1-12 approved.
2. `owned_paths` extended with `src/git/ids/check.ts`, `src/hook/git-rules.ts` and the test paths listed under Scope.
3. D1: the coordinator runs `aidlc-git migrate` on the topic worktree right after integrating this bolt and commits
   it, and reruns it (idempotent) after each later integration of an old-tooling bolt; `methodology-docs-skills`
   only verifies.
4. D2: stage commits after stage 3 use the topic worktree build of `aidlc-git`.
5. D3: the metrics note is passed to `process-metrics-report-44ef99e2`.
6. D4: every red/green run and ad-hoc vitest runs under `flock -w 3600 /tmp/claude-1000/gate-test-scan-each.lock`;
   ad-hoc vitest with `--maxWorkers=2`.
