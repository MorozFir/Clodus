---
stage: plan
bolt: git-model-migration-44ef99e2
created: 2026-10-20T13:51:00Z
---

# Plan - git-model

## Objective

Remove the legacy code path of `aidlc-git`: an intent without a `git:` block of schema `aidlc-git-state/v2` is refused
with a command-free instruction, `status` has no `legacy` state, `intent finish` fails on a complete bolt without a
block, and the Bash guard denies creating old long work branches while commit/push on existing ones stay accepted
(CP3 decision 12). Close the five deferred findings f-5e3d88dd1043, f-f2956cc39b06 (from git-model-branches),
f-11e061bfe38e, f-1b791c22b805 and f-a14bd50653ee (from git-model-integration). Deliver the conversion of the existing
`git:` blocks of this repository as a one-off script kept only in the bolt directory
(`memory-bank/bolts/git-model-migration-44ef99e2/scripts/convert-git-blocks.mjs`, `--dry-run`, idempotent); the
coordinator runs it on the topic branch after this bolt is integrated. Stories: legacy-path-removal (automated),
git-block-migration (manual checks of the script).

## Scope Change (2026-10-20, human decision)

The first loop of this bolt (archived in `verification.aborted-20261020T134910Z`) planned an `aidlc-git migrate`
command. The developer dropped the command (single-user repository; FR-15 updated on the topic branch, commit
24e7bf5). The loop was aborted with the reason "scope change: migrate command dropped (human decision)" and
reinitialised with this plan. The implementation of the first loop was committed as WIP (e72e313) and removed again
(d13d122) so that the red gate of this plan runs on a tree without it; stage 3 re-applies it without the migrate
module. The refusal messages no longer name `aidlc-git migrate` (coordinator decision, option 1): the story text of
legacy-path-removal was updated in those message strings only; git-block-migration was rewritten for the one-off
script.

## Criteria

Criteria are copied verbatim from the stories; edge cases are `<story>#EC-<n>` in table order.

### legacy-path-removal

- `legacy-path-removal#AC-1`: **Given** an intent `requirements.md` without a `git:` block, **When** `aidlc-git status --intent <intent-id>`, `bolt start`, `integrate`, `commit`, `sync`, `pr prepare` or `intent finish` runs for it, **Then** each exits 3 with "intent <intent-id> has no git block of schema aidlc-git-state/v2; convert its git block to schema aidlc-git-state/v2"
- `legacy-path-removal#AC-2`: **Given** an intent block without `schema: aidlc-git-state/v2` (for example with `inception_branch` or `base_branch`), **When** the same commands run, **Then** each exits 3 with the same instruction
- `legacy-path-removal#AC-3`: **Given** a `bolt.md` with `status: complete` and no `git:` block, **When** `intent finish <intent-id> --no-fetch` runs, **Then** it exits 3 with a failure of check `bolt` naming the bolt and "convert it to schema aidlc-git-state/v2", not a warning
- `legacy-path-removal#AC-4`: **Given** the TypeScript sources, **When** `npm run typecheck` runs, **Then** it passes and the `status` result types have no `legacy` state value and no `legacy` field of `IntentEntry`, and `grep -rn "legacy bolt" integrations/specsmd/src/git` finds no match outside test files
- `legacy-path-removal#AC-5`: **Given** the Bash guard, **When** a hook input creates a branch with an old work name (`git switch -c feature/x--construction--a-b--i-12345678`), **Then** it is denied and the message names `bolt/<bolt-id>`; **When** a commit or push runs on an existing old-form branch, **Then** the repository git hook still accepts it
- `legacy-path-removal#AC-6`: **Given** legacy intent ids without a hash (for example `verification-agents`), **When** any command uses them, **Then** they are accepted as before (id format is not part of this removal)
- `legacy-path-removal#AC-7`: **Given** the full test suite of `integrations/specsmd`, **When** `npm run check` runs, **Then** it passes with the tests of the removed paths deleted or rewritten to the new behavior
- `legacy-path-removal#EC-1`: Planned bolt (never started) without a `git:` block -> Accepted by `bolt start`; it receives a block at start
- `legacy-path-removal#EC-2`: Complete bolt of a finished intent with `branch: null` after migration -> Accepted; integration derived from git
- `legacy-path-removal#EC-3`: `aidlc-gate init` for a bolt without `git.base_commit` -> Unchanged (gate fallback stays, see out of scope)
- `legacy-path-removal#EC-4`: `status` without `--intent` and one unmigrated intent -> Exit 3 naming that intent; other intents are not reported partially

### git-block-migration (one-off script, manual)

- `git-block-migration#AC-1`: **Given** a fixture repository with old blocks in `memory-bank/intents/*/requirements.md` and `memory-bank/bolts/*/bolt.md`, **When** the script runs with `--dry-run`, **Then** it exits 0, prints for each file that would change the keys removed and added, and `git status --porcelain` is empty afterwards
- `git-block-migration#AC-2`: **Given** a `requirements.md` block with `topic_branch`, `base_branch`, `topic_worktree`, `provider` and any of `inception_branch`, `inception_worktree`, `inception_provider`, `inception_integrated_commit`, `operations_branch`, `operations_worktree`, `operations_provider`, `operations_integrated_commit`, **When** the script runs, **Then** the block is `{schema: aidlc-git-state/v2, topic_branch, target_branch: <old base_branch>, topic_worktree, provider}` (keys absent before stay absent) and the other frontmatter keys and the body are byte-identical
- `git-block-migration#AC-3`: **Given** a `bolt.md` block with `provider`, `branch`, `worktree`, `base_commit`, `integrated_commit` and optionally `work_branch`, **When** the script runs, **Then** the block is `{schema: aidlc-git-state/v2, provider, branch, worktree, base_commit}` and the rest of the file is byte-identical
- `git-block-migration#AC-4`: **Given** an intent `requirements.md` without a `git:` block, or a `bolt.md` with `status: complete` that has no `git:` block, **When** the script runs, **Then** the intent gets `{schema: aidlc-git-state/v2, topic_branch: null, target_branch: <project target_branch>, topic_worktree: null}` and the bolt gets `{schema: aidlc-git-state/v2, provider: null, branch: null, worktree: null, base_commit: null}`; a planned bolt that was never started gets no block
- `git-block-migration#AC-5`: **Given** a bolt whose old `integrated_commit` differs from the integration commit derived from git (trailer or historical `merge(<intent-id>): integrate bolt <bolt-id>` subject reachable from `HEAD`), or a recorded old work branch of a complete bolt that exists locally and is not an ancestor of `HEAD`, **When** the script runs, **Then** it exits 3 listing each such bolt or branch, and no file is written
- `git-block-migration#AC-6`: **Given** a converted tree, **When** the script runs again, **Then** it exits 0 with "0 files changed" and every file is byte-identical; **When** it runs with `--dry-run`, **Then** it lists no file
- `git-block-migration#AC-7`: **Given** a temporary clone of this repository after `git-model-integration-44ef99e2` is integrated, **When** the script and then `aidlc-git status` run on the topic branch, **Then** `status` exits 0 without warnings and reports each historical bolt once, every bolt with `status: complete` as `integrated` with `merge_commit` equal to its `integrate bolt <bolt-id>` merge, and no entry with state `legacy`
- `git-block-migration#AC-8`: **Given** `memory-bank` files with uncommitted changes among the files to convert, **When** the script runs without `--dry-run`, **Then** it exits 3 naming them and writes nothing
- `git-block-migration#EC-1`: Block already `aidlc-git-state/v2` with extra unknown keys -> Left unchanged; reported as a warning in the dry run
- `git-block-migration#EC-2`: `requirements.md` with a block but an empty `base_branch` -> `target_branch` set to the project `target_branch`
- `git-block-migration#EC-3`: Frontmatter that cannot be parsed -> Exit 3 naming the file; nothing written
- `git-block-migration#EC-4`: `bolt.md` is a symbolic link -> Exit 3 naming the file; nothing written
- `git-block-migration#EC-5`: Complete bolt with no derivable integration and no old `integrated_commit` -> Converted; listed in the output as "not integrated"
- `git-block-migration#EC-6`: Intent of the current topic branch (this intent, v1 block with `inception_branch: null`) -> Converted like the others

### Deferred findings

- `f-5e3d88dd1043` (git-model-branches): `status` read only `target_branch` of the block, so an old hotfix intent with
  `base_branch: main` was compared with the project target -> resolved by the conversion (`base_branch` becomes
  `target_branch`) and by refusing unconverted blocks (`legacy-path-removal#AC-2`); regression test: a v2 hotfix
  intent with `target_branch: main` reports its topic state against `<remote>/main`.
- `f-f2956cc39b06` (git-model-branches): `assertNoActiveSession` (`src/git/commands/start.ts`) skips an unreadable
  record unless its id carries the intent hash -> a record that cannot be read is skipped only when its bolt id ends
  with an 8-hex hash that differs from the intent hash; otherwise `bolt start` refuses (exit 3) naming the file.
- `f-1b791c22b805`, `f-a14bd50653ee` (git-model-integration): `intentBolts` (`src/git/state/verify-loop.ts`) has the
  same gap for `sync` and `integrate` -> the same "foreign only" rule, and a bolt directory whose `bolt.md` is missing
  while its `verification/state.json` exists is refused (exit 3 naming the file) unless the id is foreign.
- `f-11e061bfe38e` (git-model-integration, rule R1): the matcher of `id check` (`src/git/ids/check.ts` `matcherOf`)
  slices the intent id out of old-form work branch names -> the old-form matching is removed: a bolt id matches
  `bolt/<bolt-id>`, a branch recorded in `git.branch` of its `bolt.md` (work tree or tree of any ref), and, for plain
  ids, a branch segment equal to the id; no part of a branch name is read as an id.

## Scope

Profile: `ts`

- `production_globs`: profile default `integrations/specsmd/src/**/*.ts`. Files expected to change (`owned_paths`):
  `src/git/state/git-state.ts` (v2 key sets, schema check, refusal message), `src/git/commands/start-context.ts`
  (`readIntentGit`), `src/git/commands/integrate-resolve.ts` (worktree fallback accepts only v2 records),
  `src/git/commands/start.ts` (`intent start` on a non-v2 block, f-f2956cc39b06), `src/git/commands/status.ts`,
  `src/git/finish/checks.ts`, `src/git/state/verify-loop.ts`, `src/git/ids/check.ts`, `src/git/ids/ids.ts` (comment
  only, D5 of the first loop), `src/hook/git-rules.ts` (`checkBranchName`), `src/git/commands/commit.ts` (comment
  only). No migrate module, no CLI registration (`src/git/cli.ts` unchanged against the base).
- Not changed: `src/hook/bash-rules.ts`, hook types, `src/hook/git-hook.ts` (tests only), `src/gate/**`,
  `src/autonomy/**`, `src/run/**`, `src/models/**`, `src/metrics/**`, `src/git/worktree/orca-client.ts`,
  `src/git/rules/branch-names.ts`, `.specsmd/**`, `memory-bank/intents/*/requirements.md`, other bolts' `bolt.md`.
- `test_globs`: profile defaults. Test changes for the reduced scope (phase test-authoring, by the test author):
  delete `src/git/migrate/migrate-{bolt,dry-run,intent,legacy,refusals}.test.ts`; rewrite
  `src/git/migrate/migrate-status.test.ts` (keeps `legacy-path-removal#EC-2` and f-5e3d88dd1043) and
  `src/git/commands/legacy-id-accepted.test.ts` (keeps `#AC-6`, `#EC-1`) to v2 fixtures written directly, without the
  `migrate` command; move or reduce `src/git/migrate/test-helpers.ts` (no `migrate()` helper; fixture builders stay
  where the remaining tests need them); update the expected refusal strings in every test that asserts
  "run aidlc-git migrate" to the strings of `#AC-1` and `#AC-3`; update `vc-02-test-plan.md`.
- `stub_files`: none. Every planned test drives existing commands (`status`, `bolt start`, `integrate`, `commit`,
  `sync`, `pr prepare`, `intent finish`, `id check`, the Bash guard), so a missing behaviour fails as an assertion.
- One-off script (not production, not under `integrations/`, no locked tests):
  `memory-bank/bolts/git-model-migration-44ef99e2/scripts/convert-git-blocks.mjs`, written in this bolt directory
  (phases planning and test-authoring allow bolt directory documents); it is the conversion logic of the first loop
  (e72e313) ported to an ES module that imports the built modules of `integrations/specsmd/dist` (frontmatter writer
  with symlink refusal and atomic rename, integration history, git config); usage
  `node memory-bank/bolts/git-model-migration-44ef99e2/scripts/convert-git-blocks.mjs [--dry-run] [--json]`, run in
  the work tree to convert.
- Public interfaces touched:
  - `readIntentGit` and every command that reads an intent block (`bolt start`, `integrate`, `commit`, `sync`,
    `pr prepare`, `intent finish`, `publish`, `release`, `hotfix`, `intent start`, `status --intent`): exit 3 with
    `intent <intent-id> has no git block of schema aidlc-git-state/v2; convert its git block to schema aidlc-git-state/v2`
  - `aidlc-git status`: `State` without `legacy`, `IntentEntry` without `legacy`; refuses (exit 3) an unconverted
    intent; an intent with `topic_branch: null` reads integrations from the history of `HEAD`
  - `aidlc-git intent finish`: complete bolt without a block is a failure of check `bolt`:
    `bolt <bolt-id> has no git block; convert it to schema aidlc-git-state/v2`
  - `aidlc-git id check --kind bolt`: no old-form branch matching by name parts
  - Bash guard (`branch-name` rule): creating a branch of kind `work` is denied with a message naming `bolt/<bolt-id>`

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `legacy-path-removal#AC-1`, `#AC-2` | `git/commands/legacy-intent-refusal.test.ts` | one test per command and block variant (no block, v1 with `base_branch`, v1 with `inception_branch`, v2 keys without the marker, `schema: aidlc-git-state/v1`); exact message; nothing changed |
| `legacy-path-removal#AC-3` | `git/finish/checks-legacy-bolt.test.ts` | failure of check `bolt` with the new string; no warning |
| `legacy-path-removal#AC-4` | `git/commands/status-no-legacy.test.ts` | runtime JSON has no `legacy`; source scan for `legacy bolt` and the `"legacy"` member of `State`; typecheck by the green gate |
| `legacy-path-removal#AC-5` | `hook/git-rules-old-work-branch.test.ts`, `hook/git-hook-old-work-branch.test.ts` | creation denied (switch, checkout, branch, worktree add); repository hook accepts commit and push on an old-form branch (regression) |
| `legacy-path-removal#AC-6`, `#EC-1` | `git/commands/legacy-id-accepted.test.ts` | rewritten to v2 fixtures of unhashed intents |
| `legacy-path-removal#AC-7` | manual (green gate) | `npm run check` = build, lint, typecheck, full suite |
| `legacy-path-removal#EC-2` | `git/migrate/migrate-status.test.ts` (or its new location) | v2 bolt with `branch: null` of a finished intent: `status` integrated, `intent finish` passes |
| `legacy-path-removal#EC-3` | manual | `src/gate/**` not changed; existing gate tests run in the green suite |
| `legacy-path-removal#EC-4` | `git/commands/status-no-legacy.test.ts` :: one unconverted intent | exit 3 naming that intent; no partial result |
| `f-5e3d88dd1043` | `git/migrate/migrate-status.test.ts` (or its new location) | v2 hotfix intent with `target_branch: main` |
| `f-f2956cc39b06` | `git/commands/start-legacy-unreadable.test.ts` | |
| `f-1b791c22b805`, `f-a14bd50653ee` | `git/state/verify-loop-legacy.test.ts` | |
| `f-11e061bfe38e` | `git/ids/check-old-work-branch.test.ts` | |
| `git-block-migration#AC-1..AC-8`, `#EC-1..EC-6` | manual | the script is checked at CP-C: fixture repositories built from the shapes of the first loop's fixtures (scratchpad) and a temporary clone of this repository (dry run, conversion, second run, `status`); outputs quoted in `vc-04-verification-report.md` |

## Interpretations (to confirm at CP-A)

1. The interpretations 2-12 of the first loop stay for the script and for the legacy removal, with `migrate`
   replaced by the script: v2 key sets (intent `schema, topic_branch, target_branch, topic_worktree, provider`; bolt
   `schema, provider, branch, worktree, base_commit`); a v2 block still holding old keys is converted, a block with
   unknown keys is left unchanged with a warning; every intent without a block gets the null block whatever its
   status, bolts only when `complete`; `integrated_commit` must equal the `HEAD`-derived integration; the unmerged
   old-branch refusal applies to complete bolts; `--dry-run` runs every check except the uncommitted-files check;
   `topic_branch: null` reads the `HEAD` history; v1 bolt blocks stay readable; `intent start` refuses a non-v2
   block; old-form names built from ids in `status` and `bolt start` stay.
2. Test-author interpretations (a)-(e) approved at the first CP-B stay where they still apply: (a) top-level
   `work_branch` is not touched by the script; (b) `integrated_commit: null` means no recorded value; (c) `commit` is
   tested in its intent-stage form; (d) for an unhashed intent a bolt id with an 8-hex hash suffix is foreign;
   (e) the AC-4 grep is literal (the `ids.ts` comment is reworded).
3. The script is a record, not a tool: it is reviewed in stage 4 as part of the bolt diff, but no finding on it is
   load-bearing through tests; its manual checks are shown at CP-C.

## Properties

- `legacy-path-removal#AC-1` / `#AC-2`: For any intent block that is missing or lacks `schema: aidlc-git-state/v2`,
  every command that reads it SHALL exit 3 with the instruction and SHALL leave refs, worktrees and files unchanged.

## Security Surface

- Entry points: frontmatter of `requirements.md` and `bolt.md` (block keys, `status`, `intent`), bolt directory names,
  hook input commands that create branches, branch names recorded in blocks (id check); for the script also commit
  subjects and trailers of the `HEAD` history and local branch names.
- Trust boundaries: recorded values become git arguments; directory names become paths; a crafted file may be a
  symbolic link or break the YAML parser.
- Sinks: hook deny decisions, refusal messages, the script's atomic rewrite of `requirements.md` and `bolt.md`.
- Controls: `assertIdentifier`, refs as `refs/heads/<name>`, `assertNotSymlink` and atomic rename in
  `writeGitBlock`; the script never commits, deletes or touches other worktrees.

## Loop Budget

- `max_rounds: 3`, `max_extra_rounds: 1` (project defaults kept). Justification: the reduced scope has 11 automated
  criteria and 5 deferred findings on existing commands; the risk `data-migration` now sits in a manual script; the
  previous bolts of the unit finished within this budget.

## Loop Overrides

none

## Constraints and Compatibility

1. Live repository after integration: every `aidlc-git` command that reads the v1 block of `parallelisation-44ef99e2`
   exits 3 until the conversion script has run on that tree. Decided at the first CP-A (D1, adapted to the script):
   the coordinator runs the script on the topic worktree right after integrating this bolt and commits it, and reruns
   it after each later integration of an old-tooling bolt.
2. Stage commits after stage 3 use the topic worktree build of `aidlc-git` or plain conventional commits (D2); the
   intent-stage form of `commit` refuses the v1 block of this intent with this worktree's build, the bolt-stage form
   does not read the intent block (corrected after f-553f15217bc6).
3. Metrics: `src/metrics/git-metrics.ts` reads `inception_branch` / `operations_branch`; the conversion removes them
   (D3, note for `process-metrics-report-44ef99e2`).
4. The topic branch is never merged into this bolt branch.

## Prior Decisions

`memory-bank/standards/decision-index.md` does not exist. Binding: CP3 decisions 8 and 12; rule R1 of
`git-workflow-87d7fac1`; `CLAUDE.md` section 4; human scope decision of 2026-10-20 (FR-15, commit 24e7bf5 on the
topic); coordinator decisions of the first loop D1-D5 and the message wording (option 1).

## CP-A Decisions (2026-10-20T13:55:26Z, approved by Egor Morozov through the coordinator, level autonomous)

1. Reduced plan, loop budget (`max_rounds: 3`, `max_extra_rounds: 1`) and the carried-over interpretations
   approved.
2. Constraints D1 (the coordinator runs the conversion script on the topic worktree after integrating this bolt and
   after each later integration of an old-tooling bolt, then commits), D2 and D3 kept.
