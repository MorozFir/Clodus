---
stage: plan
bolt: git-model-branches-44ef99e2
created: 2026-10-19T18:50:00Z
---

# Plan - git-model

## Objective

Deliver the branch half of the new git model in `aidlc-git`: `intent start` adopts the branch of the current worktree
(or creates `<type>/<name>` from a protected branch), the target branch is a project setting with an intent override
used by `pr prepare` / `intent finish`, stage branches are removed (`stage start`, `integrate --stage` refuse; inception
and operations commits go to the topic branch), isolated bolts get `bolt/<bolt-id>` and the guards accept that name,
and a session bolt runs directly on the topic branch with a stable `base_commit` and a completion commit carrying
`Bolt:`/`Intent:` trailers. Stories: intent-start-on-current-branch, configurable-target-branch, remove-stage-branches,
short-bolt-branches, session-bolt-on-topic.

## Criteria

Criteria are copied verbatim from the stories; edge cases are `<story>#EC-<n>` in table order.

### intent-start-on-current-branch

- `intent-start-on-current-branch#AC-1`: **Given** a temporary repository with protected branches `main` and `dev` and the current worktree on an existing branch `feature/x` with no `git:` block for intent `x-1234abcd`, **When** `aidlc-git intent start --intent x-1234abcd` runs in that worktree, **Then** it exits 0, the output of `git for-each-ref refs/heads` and `git worktree list --porcelain` is unchanged, and `memory-bank/intents/x-1234abcd/requirements.md` of the current worktree has the `git:` block `{schema: aidlc-git-state/v2, topic_branch: feature/x, target_branch: <target>, topic_worktree: <real path of the worktree>}` with no other key (no `base_branch`, `provider`, `inception_*`, `operations_*`)
- `intent-start-on-current-branch#AC-2`: **Given** the current worktree on `dev`, **When** `aidlc-git intent start --intent x-1234abcd --type feature --name y` runs, **Then** it exits 0, branch `feature/y` exists with its tip equal to the `dev` HEAD before the call, `git symbolic-ref HEAD` of the current worktree prints `refs/heads/feature/y`, no worktree is added, and the recorded `topic_branch` is `feature/y`
- `intent-start-on-current-branch#AC-3`: **Given** the current worktree on `dev`, **When** `aidlc-git intent start --intent x-1234abcd` runs without `--type`/`--name`, **Then** it exits 2 with a message that names `--type feature|fix|hotfix --name <kebab-name>`, and no branch or file is created
- `intent-start-on-current-branch#AC-4`: **Given** the current worktree on a non-protected branch, **When** `--type` or `--name` is passed, **Then** the command exits 2 with a message that the current branch is adopted and these options apply only on a protected branch; nothing is written
- `intent-start-on-current-branch#AC-5`: **Given** the current worktree on `dev`, **When** `--type release`, a non-kebab `--name`, or a `<type>/<name>` that already exists locally is passed, **Then** the command exits 2 for the invalid type or name and 3 for the existing branch, and no branch or file is created
- `intent-start-on-current-branch#AC-6`: **Given** a detached `HEAD`, a current branch `bolt/<bolt-id>`, or a current branch that the branch name rules classify as invalid (for example `wip`), **When** `intent start` runs, **Then** it exits 3 with the reason and the accepted forms (`feature/<name>`, `fix/<name>`, `hotfix/<name>`), and nothing is written
- `intent-start-on-current-branch#AC-7`: **Given** an intent whose `requirements.md` already holds a v2 `git:` block, **When** `intent start` runs again on the same topic branch, **Then** it exits 0 reporting "already started" and the file is byte-identical; **When** it runs on another branch, **Then** it exits 3 naming the recorded topic branch
- `intent-start-on-current-branch#AC-8`: **Given** the old command, **When** `aidlc-git topic start --type feature --name y --intent x-1234abcd` runs, **Then** it exits 2 with a message that names `aidlc-git intent start`, and no branch, worktree or file is created
- `intent-start-on-current-branch#EC-1`: Adopted branch has uncommitted changes -> Allowed; nothing is committed, the block is written to the work tree
- `intent-start-on-current-branch#EC-2`: `--type hotfix` while on `dev` -> Exit 3: hotfix branches start from `main`
- `intent-start-on-current-branch#EC-3`: Current branch is an old work branch `<topic>--<stage>--...` -> Exit 3: a work branch cannot be a topic branch
- `intent-start-on-current-branch#EC-4`: Intent id with an invalid format -> Exit 2 before any git call
- `intent-start-on-current-branch#EC-5`: Two worktrees on different branches start the same intent -> The second one exits 3 when it sees the recorded block on its tree; a block on another branch is not searched
- `intent-start-on-current-branch#EC-6`: `requirements.md` is a symbolic link -> Refused by `writeGitBlock` (exit 3), nothing written

### configurable-target-branch

- `configurable-target-branch#AC-1`: **Given** `memory-bank/git.yaml` without `target_branch` and without `base_branch`, **When** `aidlc-git intent start --intent <id>` runs, **Then** the recorded `git.target_branch` is `dev`
- `configurable-target-branch#AC-2`: **Given** `target_branch: main` in `memory-bank/git.yaml`, **When** `intent start --intent <id>` runs, **Then** the recorded `target_branch` is `main`; **When** `intent start --intent <id> --target feature/other` runs, **Then** the recorded `target_branch` is `feature/other`
- `configurable-target-branch#AC-3`: **Given** the current branch `feature/x`, **When** `intent start --intent <id> --target feature/x` runs, or `git.yaml` sets `target_branch: feature/x`, **Then** the command exits 3 with "target branch equals the topic branch" and writes nothing
- `configurable-target-branch#AC-4`: **Given** a target that exists neither as `refs/heads/<target>` nor as `refs/remotes/<remote>/<target>`, **When** `intent start` runs, **Then** it exits 3 naming the missing branch and writes nothing
- `configurable-target-branch#AC-5`: **Given** an intent with `target_branch: feature/other` while `git.yaml` has `target_branch: dev`, **When** `aidlc-git pr prepare --intent <id> --no-fetch` and `aidlc-git intent finish <id> --no-fetch` run in the topic worktree, **Then** the change list is computed from `origin/feature/other..HEAD`, the MR/PR text names `feature/other` as the target, and `origin/dev` is not read
- `configurable-target-branch#AC-6`: **Given** an intent whose `git:` block has no `target_branch`, **When** `pr prepare` or `intent finish` runs, **Then** the project `target_branch` is used
- `configurable-target-branch#AC-7`: **Given** `git.yaml` with only the old key `base_branch: dev`, **When** any `aidlc-git` command loads the config, **Then** `target_branch` is `dev`; **Given** both keys with different values or a `target_branch` that is not a valid ref name, **Then** the command exits 7 naming the key
- `configurable-target-branch#AC-8`: **Given** the project default, **When** `aidlc-git config init` writes a new `git.yaml`, **Then** it contains `target_branch: dev` and no `base_branch`
- `configurable-target-branch#EC-1`: `--target` is a protected branch other than the default (`main`) -> Accepted
- `configurable-target-branch#EC-2`: `--target` is a `bolt/<bolt-id>` branch -> Exit 3: a bolt branch cannot be a target
- `configurable-target-branch#EC-3`: `--target` exists only on the remote -> Accepted; `refs/remotes/<remote>/<target>` is used for ranges
- `configurable-target-branch#EC-4`: Target branch deleted after the intent started -> `pr prepare` / `intent finish` exit 3 naming the missing `<remote>/<target>`
- `configurable-target-branch#EC-5`: `--target` with a leading `-` or `..` -> Exit 2 (invalid ref name), nothing written

### remove-stage-branches

- `remove-stage-branches#AC-1`: **Given** any arguments, **When** `aidlc-git stage start --intent <id> --stage inception` runs, **Then** it exits 2 with a message that stage branches no longer exist and names `aidlc-git commit --intent <id> --stage inception|operations` on the topic branch; no branch, worktree or file is created
- `remove-stage-branches#AC-2`: **Given** any arguments, **When** `aidlc-git integrate --intent <id> --stage inception` runs, **Then** it exits 2 with the same guidance and nothing is merged
- `remove-stage-branches#AC-3`: **Given** an intent started with `intent start` and the topic worktree on `topic_branch`, with changes under `memory-bank/intents/<id>/` and in `memory-bank/bolts/<bolt-id>/bolt.md` of bolts whose `intent` is `<id>`, **When** `aidlc-git commit --intent <id> --stage inception --summary <text>` runs, **Then** it exits 0 and one commit on the topic branch contains exactly those paths
- `remove-stage-branches#AC-4`: **Given** changes under `memory-bank/intents/<id>/`, **When** `aidlc-git commit --intent <id> --stage operations --summary <text>` runs on the topic branch, **Then** it exits 0 and the commit contains only paths under that directory
- `remove-stage-branches#AC-5`: **Given** a checked-out branch that is not the recorded `topic_branch` of the intent, **When** `aidlc-git commit --intent <id> --stage inception --summary <text>` runs, **Then** it exits 3 naming the topic branch, and nothing is committed
- `remove-stage-branches#AC-6`: **Given** a temporary repository, **When** an intent runs `intent start` -> `commit --stage inception` -> `bolt start <bolt-id>` (session) -> bolt commits -> `commit --stage operations` -> `intent finish <id> --no-fetch`, **Then** `git for-each-ref refs/heads` lists only `main`, `dev` and the topic branch, and no `git:` block contains a key that starts with `inception_` or `operations_`
- `remove-stage-branches#AC-7`: **Given** the command help, **When** `aidlc-git --help` runs, **Then** neither `stage start` nor `integrate --stage` is listed as an available form
- `remove-stage-branches#EC-1`: Inception commit with a `bolt.md` of a bolt of another intent changed -> That file is not staged; a warning names the changes outside the stage paths
- `remove-stage-branches#EC-2`: `commit --stage inception` with nothing changed in the stage paths -> Exit 3 "nothing to commit in the stage paths" (as today)
- `remove-stage-branches#EC-3`: Intent block still has an old `inception_branch` (not migrated) -> `commit --stage inception` uses `topic_branch`; old keys are ignored
- `remove-stage-branches#EC-4`: `commit --stage construction` without `--bolt` -> Exit 2 (as today)

### short-bolt-branches

- `short-bolt-branches#AC-1`: **Given** a started intent with topic `feature/x` and a planned bolt `<bolt-id>` on the topic tip, **When** `aidlc-git bolt start <bolt-id> --isolated` runs in the topic worktree, **Then** it exits 0, branch `bolt/<bolt-id>` exists with its tip equal to the topic tip, a worktree is created through the configured provider, and `bolt.md` in that worktree has the `git:` block `{schema: aidlc-git-state/v2, provider: <provider>, branch: bolt/<bolt-id>, worktree: <path>, base_commit: <topic tip>}` with no `integrated_commit` key
- `short-bolt-branches#AC-2`: **Given** `bolt_branches: always` in `memory-bank/git.yaml`, **When** `aidlc-git bolt start <bolt-id>` runs without `--isolated`, **Then** the result is the same as with `--isolated`
- `short-bolt-branches#AC-3`: **Given** `bolt_branches` absent, **When** the config is loaded, **Then** its value is `when-isolated`; **Given** any value other than `when-isolated` or `always`, **Then** every `aidlc-git` command exits 7 naming the key
- `short-bolt-branches#AC-4`: **Given** an existing branch `bolt/<bolt-id>`, **When** `bolt start <bolt-id> --isolated` runs, **Then** it exits 3 "already started" naming the branch and the recorded worktree, and creates nothing
- `short-bolt-branches#AC-5`: **Given** `classifyBranchName`, **When** it classifies `bolt/<valid-bolt-id>`, **Then** the kind is `bolt`; **When** it classifies `bolt/`, `bolt/Bad_Id`, `bolt/a/b` or `bolt/a--b`, **Then** the kind is `invalid`; **When** it classifies an old work name `feature/x--construction--a-b--i-12345678`, **Then** the kind is still `work`
- `short-bolt-branches#AC-6`: **Given** the Bash guard, **When** a hook input runs `git switch -c bolt/<valid-bolt-id>`, **Then** the branch-name rule allows it; **When** it runs `git switch -c bolt/Bad_Id`, **Then** it is denied and the message lists `bolt/<bolt-id>` among the expected names; **Given** the repository git hooks, **When** a commit is made on `bolt/<valid-bolt-id>`, **Then** the branch check accepts it
- `short-bolt-branches#AC-7`: **Given** an existing branch `bolt/<bolt-id>`, **When** `aidlc-git id check --kind bolt --id <bolt-id> --intent <intent-id> --no-fetch` runs, **Then** it exits 4 (taken) and lists the branch; the name is built from the id, no id is parsed out of the branch name
- `short-bolt-branches#AC-8`: **Given** the isolated bolt worktree, **When** `aidlc-gate init --bolt <bolt-id>` runs there, **Then** it succeeds with the recorded `base_commit` as the loop base
- `short-bolt-branches#EC-1`: `bolt/<bolt-id>` longer than `name_max_length` -> Exit 3 naming the bolt id to shorten
- `short-bolt-branches#EC-2`: Worktree path of the provider already exists -> Exit 3, branch not created (as today, `assertPathsFree`)
- `short-bolt-branches#EC-3`: Legacy bolt id without hash -> Accepted; `bolt/<legacy-id>`
- `short-bolt-branches#EC-4`: `--isolated` with `bolt_branches: always` -> Same result, no warning
- `short-bolt-branches#EC-5`: Branch `bolt` (no slash) created by hand -> Classified `invalid`

### session-bolt-on-topic

- `session-bolt-on-topic#AC-1`: **Given** `bolt_branches: when-isolated`, the topic worktree on `topic_branch` and a planned bolt `<bolt-id>` on the topic tip, **When** `aidlc-git bolt start <bolt-id>` runs there without `--isolated`, **Then** it exits 0, the output of `git for-each-ref refs/heads` and `git worktree list --porcelain` is unchanged, and `bolt.md` in the topic worktree has the `git:` block `{schema: aidlc-git-state/v2, provider: null, branch: <topic_branch>, worktree: <topic_worktree>, base_commit: <topic HEAD before the call>}`
- `session-bolt-on-topic#AC-2`: **Given** a started session bolt, **When** `aidlc-gate init --bolt <bolt-id>` runs in the topic worktree, **Then** it succeeds and the loop base equals the recorded `base_commit`; **Given** later commits on the topic branch, **When** the gate computes changed lines, **Then** they are those of `base_commit..HEAD`
- `session-bolt-on-topic#AC-3`: **Given** a started session bolt, **When** `aidlc-git commit --intent <intent-id> --bolt <bolt-id> --stage <stage> --summary <text>` runs on the topic branch, **Then** it exits 0 and commits on the topic branch; **When** the stage is `complete`, **Then** the commit message ends with the trailers `Bolt: <bolt-id>` and `Intent: <intent-id>` (`git interpret-trailers --parse` prints both)
- `session-bolt-on-topic#AC-4`: **Given** a worktree whose checked-out branch is not `topic_branch`, **When** `bolt start <bolt-id>` runs without `--isolated` and `bolt_branches` is `when-isolated`, **Then** it exits 3 with a message that names `--isolated` and the topic worktree, and writes nothing
- `session-bolt-on-topic#AC-5`: **Given** another bolt of the same intent started as a session bolt whose `status` in `bolt.md` is not `complete`, **When** `bolt start <other-bolt-id>` runs without `--isolated`, **Then** it exits 3 naming the active session bolt and suggesting `--isolated`
- `session-bolt-on-topic#AC-6`: **Given** a session bolt that is already started (`git.branch` recorded and `status` not `complete`), **When** `bolt start <bolt-id>` runs again, **Then** it exits 3 "already started" and the block is unchanged
- `session-bolt-on-topic#EC-1`: Topic worktree has uncommitted changes at `bolt start` -> Allowed; `base_commit` is the committed `HEAD`
- `session-bolt-on-topic#EC-2`: Session bolt and an isolated bolt of the same intent at the same time -> Allowed; integration of the isolated bolt waits (see `single-merge-integration`)
- `session-bolt-on-topic#EC-3`: `requires_bolts` not integrated -> Exit 3 as for isolated bolts (`integration-state-from-git`)
- `session-bolt-on-topic#EC-4`: `bolt_branches: always` without `--isolated` -> Isolated path, never a session bolt

## Scope

Profile: `ts`

- `production_globs`: profile default `integrations/specsmd/src/**/*.ts`. Files expected to change:
  - owned: `src/git/commands/start.ts`, `src/git/commands/start-context.ts`, `src/git/commands/commit.ts`,
    `src/git/commands/commit-files.ts`, `src/git/commands/commit-paths.ts`, `src/git/commands/config-init.ts`,
    `src/git/config/config.ts`, `src/git/rules/branch-names.ts`, `src/git/state/git-state.ts`,
    `src/git/worktree/*` (no change to `orca-client.ts`), `src/git/cli.ts`, `src/hook/git-rules.ts`
  - requested extension (CP-A decision 1): `src/shared/cli.ts` (optional `hidden` flag so removed forms are not listed
    in `--help`), `src/git/commands/integrate.ts` (`--stage` refused with exit 2), `src/git/commands/integrate-resolve.ts`
    (accept the recorded `bolt/<bolt-id>` branch of a bolt target, so isolated bolts stay integrable by the current
    integrate path until `git-model-integration`), `src/git/commands/topic-file.ts` (target from the intent block),
    `src/git/finish/checks.ts` (stage check removed, target passed through), `src/git/ids/check.ts` (`bolt/<id>` built
    from the id), `src/git/commands/flow.ts`, `src/git/commands/publish.ts`, `src/git/commands/status.ts` (read the
    renamed `target_branch`), `src/schema/git-config.schema.json` (`target_branch`, `bolt_branches`)
  - `src/hook/git-hook.ts` needs no change: `branchProblem` already accepts every kind except `protected`/`invalid`
  - `src/gate/loop/commands-lifecycle.ts` needs no change: `initialBaseCommit` accepts `branch` = topic branch
- `test_globs`: profile defaults. New tests are created in owned test paths; existing tests that assert the removed
  behaviour (`topic start` creating branches, `stage start`, `integrate --stage`, `bolt start` building
  `<topic>--construction--...`, `base_branch` in `config init`) are updated or removed by the test author in phase
  `test-authoring`, never by the implementer. Requested test ownership extension: `integrations/specsmd/src/git/**/*.test.ts`,
  `integrations/specsmd/src/git/test-helpers.ts`, `integrations/specsmd/src/hook/git-*.test.ts`,
  `integrations/specsmd/src/shared/cli*.test.ts`.
- `stub_files`: none. Tests drive the CLI through `runGitCli` (`src/git/test-helpers.ts`) and call only existing exports
  (`classifyBranchName`, `loadGitConfig`, the hook entry points), so they load without new symbols; a missing behaviour
  fails as an assertion.
- Public interfaces touched:
  - `aidlc-git intent start --intent <id> [--type feature|fix|hotfix --name <kebab>] [--target <branch>]` (new)
  - `aidlc-git bolt start <bolt-id> [--isolated]` (new option; default `when-isolated` gives a session bolt)
  - `aidlc-git topic start`, `aidlc-git stage start`, `aidlc-git integrate --stage`: exit 2 with guidance, hidden from help
  - `aidlc-git commit --stage inception|operations` targets `topic_branch`; `--stage complete` adds `Bolt:`/`Intent:` trailers
  - `aidlc-git pr prepare`, `aidlc-git intent finish`: range and MR/PR target from `git.target_branch` of the intent
  - `aidlc-git id check --kind bolt`: matches `bolt/<id>`
  - `memory-bank/git.yaml` schema: `target_branch` (alias `base_branch`), `bolt_branches: when-isolated | always`
  - `git:` block schema `aidlc-git-state/v2` for intents (`schema, topic_branch, target_branch, topic_worktree`) and
    bolts (`schema, provider, branch, worktree, base_commit`)
  - `BranchKind` gains `bolt`; `GitConfig` gains `target_branch` (renamed from `base_branch`) and `bolt_branches`
  - Bash guard `checkBranchName` / `EXPECTED_NAMES` list `bolt/<bolt-id>`

## Planned Traceability

Test files (all under `integrations/specsmd/src/`); the test author may split or rename them within the test globs.

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `intent-start-on-current-branch#AC-1..AC-7`, `#EC-1..EC-6` | `git/commands/start-intent.test.ts` :: one test per criterion | temporary repos with `makeRepoWithRemote`; refs and worktree list compared before/after |
| `intent-start-on-current-branch#AC-8` | `git/cli-git-model.test.ts` :: topic start refused with guidance | |
| `configurable-target-branch#AC-1..AC-4`, `#EC-1..EC-3`, `#EC-5` | `git/commands/start-intent.test.ts` :: target resolution tests | |
| `configurable-target-branch#AC-5`, `#AC-6`, `#EC-4` | `git/commands/start-target-delivery.test.ts` :: pr prepare / intent finish use the intent target | assert range via generated change list and MR/PR target; `origin/dev` removed or diverged to prove it is not read |
| `configurable-target-branch#AC-7` | `git/config/config-target.test.ts` | alias, conflict and invalid ref -> exit 7 |
| `configurable-target-branch#AC-8` | `git/commands/config-init-target.test.ts` | |
| `remove-stage-branches#AC-1`, `#AC-2`, `#AC-7` | `git/cli-git-model.test.ts` | help text of `aidlc-git --help` and `aidlc-git integrate --help` |
| `remove-stage-branches#AC-3..AC-5`, `#EC-1..EC-4` | `git/commands/commit-topic.test.ts` | |
| `remove-stage-branches#AC-6` | `git/commands/start-lifecycle.test.ts` :: end-to-end intent without stage branches | asserts the ref list and the git block keys; the exit code of `intent finish` is not asserted, because recognising a session bolt as integrated belongs to `integration-state-from-git` (bolt `git-model-integration`) |
| `short-bolt-branches#AC-1..AC-4`, `#EC-1..EC-4` | `git/commands/start-bolt-branches.test.ts` | git provider; Orca path through the existing fake client |
| `short-bolt-branches#AC-5`, `#EC-5` | `git/rules/branch-names-bolt.test.ts` | |
| `short-bolt-branches#AC-6` | `hook/git-rules-bolt-branches.test.ts` | Bash guard via the hook entry; repository hook via `aidlc-hook git-hook` on a commit on `bolt/<id>` |
| `short-bolt-branches#AC-7` | `git/commands/start-bolt-branches.test.ts` :: id check reports the bolt branch taken | runs `aidlc-git id check` |
| `short-bolt-branches#AC-8` | `git/commands/start-bolt-branches.test.ts` :: gate init in the isolated worktree | runs `aidlc-gate init` (CLI) in the created worktree |
| `session-bolt-on-topic#AC-1`, `#AC-4..AC-6`, `#EC-1`, `#EC-3`, `#EC-4` | `git/commands/start-session-bolt.test.ts` | |
| `session-bolt-on-topic#AC-2` | `git/commands/start-session-bolt.test.ts` :: gate init base and changed lines | changed lines through the gate base (`base_commit..HEAD` diff), no gate code change |
| `session-bolt-on-topic#AC-3` | `git/commands/commit-topic.test.ts` :: session bolt commits and completion trailers | `git interpret-trailers --parse` |
| `session-bolt-on-topic#EC-2` | `git/commands/start-session-bolt.test.ts` :: isolated bolt allowed while a session bolt runs | only the start is checked; integration ordering belongs to `single-merge-integration` |

No criterion is `manual`.

## Properties

- `short-bolt-branches#AC-5`: For any string `s`, `classifyBranchName("bolt/" + s)` SHALL return kind `bolt` exactly
  when `s` is a kebab-case identifier without `--` and without `/`, and kind `invalid` otherwise.
- `intent-start-on-current-branch#AC-1` / `#AC-5` / `#AC-6`: For any refused invocation of `intent start` (exit 2 or 3),
  the set of local refs, the worktree list and the bytes of the work tree SHALL be unchanged.
- `intent-start-on-current-branch#AC-7`: For any intent with a v2 block, a repeated `intent start` on the recorded topic
  branch SHALL leave `requirements.md` byte-identical.

## Security Surface

- Entry points: CLI arguments of `aidlc-git` (`--intent`, `--type`, `--name`, `--target`, bolt id, `--isolated`),
  `memory-bank/git.yaml` keys (`target_branch`, `base_branch`, `bolt_branches`), frontmatter of `requirements.md` and
  `bolt.md` (recorded branch, worktree, base commit, status), branch names seen by the Bash guard and the git hook.
- Trust boundaries: values from the command line and from repository files become git arguments (`git switch -c`,
  `rev-parse`, ranges `<remote>/<target>..HEAD`) and file paths (`requirements.md`, `bolt.md` writes).
- Sinks: `git` subprocesses (argument injection through names starting with `-`, `..` ranges), file writes through
  `writeGitBlock` (symbolic links refused), worktree creation through the provider, MR/PR text file, hook allow/deny
  decisions.
- Controls in place: `assertRefName` / `assertConfigRefName`, `validateSlug`, `assertIdentifier`, symlink refusal in
  `writeGitBlock`, `toPathspec`.

## Loop Budget

- `max_rounds: 3`, `max_extra_rounds: 1` (project defaults kept). Justification: 37 acceptance criteria and 24 edge
  cases across five stories and a public CLI interface argue for a larger budget, but the stories are precise
  (exit codes, block keys, ref lists), every criterion is automatically testable, and at `autonomous` the coordinator
  can raise the budget with `aidlc-gate budget` (CP3 decision 3) if load-bearing findings remain.

## Loop Overrides

none

## Constraints and Compatibility (CP3 decision 12, task brief)

- This intent's own construction runs on the current `aidlc-git`: `commit`, `integrate` and `status` keep working for
  existing old-form work branches and blocks with `integrated_commit`. `classifyBranchName` keeps kind `work` for old
  names; `buildBranchName` stays for the legacy readers (`status`, `integrate-resolve`).
- `integrate` (merge plus record commit) is unchanged except the `--stage` refusal and the acceptance of a recorded
  `bolt/<bolt-id>` branch; one-merge integration and git-derived state are `git-model-integration`.
- `memory-bank/git.yaml` of this repository is not edited in this bolt (CP-A decision 2): the `base_branch` alias keeps
  it valid, and adding `target_branch`/`bolt_branches` would make the topic worktree config unreadable for any
  `aidlc-git` build that predates this bolt (unknown keys are a configuration error), which other bolts of this intent
  still run until they are integrated. `methodology-docs-skills` owns the file afterwards.
- Behaviour change for the coordinator after integration: `bolt start <id>` without `--isolated` starts a session bolt
  on the topic branch; worker bolts must be started with `--isolated` and get `bolt/<bolt-id>`.
- `src/git/worktree/orca-client.ts` is not changed. `src/hook/bash-rules.ts` is not touched.
- Skill text (`.specsmd/**`) still names `topic start` / `stage start`; it is updated by `methodology-docs-skills`.

## Prior Decisions

`memory-bank/standards/decision-index.md` does not exist. Binding: CP3 decisions 7 (session bolt integrated by
`Bolt:`/`Intent:` trailers of its `complete` commit), 9 (`git switch -c <type>/<name>` in the coordinator terminal),
12 (old work branches: creation denied later, commit/push on existing ones allowed); rule R1 of `git-workflow-87d7fac1`
(branch names are built from ids, never parsed into ids).

## CP-A Decisions (2026-10-19T18:36:37Z, approved by Egor Morozov through the coordinator, level autonomous)

1. `owned_paths` extended with the production and test paths listed under Scope.
2. `memory-bank/git.yaml` is left to `methodology-docs-skills`.
3. `Bolt:`/`Intent:` trailers are rendered in `commit.ts` for every `complete` commit; `templates.ts` is unchanged.
4. Noted by the coordinator: after integration, worker bolts are started with `bolt start --isolated`.
