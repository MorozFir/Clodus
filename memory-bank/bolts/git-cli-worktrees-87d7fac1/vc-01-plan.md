---
stage: plan
bolt: git-cli-worktrees-87d7fac1
created: 2026-10-10T14:50:00Z
---

# Plan - git-cli

## Objective

Deliver worktree creation for `aidlc-git`: the `WorktreeProvider` interface with an Orca provider (behind an
`OrcaClient` interface, fake in tests) and a git provider, provider selection with a logged fallback, branch rename and
verification after an Orca create; `topic start`, `stage start` and `bolt start`; the recorded `git:` blocks of
`requirements.md` and `bolt.md` with git events in the logs; `aidlc-gate init` using `git.base_commit`; `status`.
The plan also contains the follow-ups deferred at CP-C of git-cli-foundation-87d7fac1 (kind deferred).
Stories: worktree-provider-orca-git, start-topic-branch, start-stage-and-bolt-branches, record-git-state,
gate-init-base-commit, report-git-status.

## Criteria

Copied verbatim from the story files. Criteria `follow-up#AC-n` are the deferred findings of
`memory-bank/bolts/git-cli-foundation-87d7fac1/verification/findings.json` (status ACCEPTED, kind deferred); their text
is the claim of the finding turned into an expected behaviour.

### worktree-provider-orca-git

- `worktree-provider-orca-git#AC-1`: **Given** `worktree_provider: orca` and `orca status` reports a reachable runtime, **When** a worktree is created, **Then** `orca worktree create --name <branch> --base-branch <base> --parent-worktree branch:<parent> --json` is called
- `worktree-provider-orca-git#AC-2`: **Given** Orca returned a branch different from the requested name with no own commits and head equal to the base, **When** the result is verified, **Then** the branch is renamed to the requested name and `provider: orca`, actual path and base are returned
- `worktree-provider-orca-git#AC-3`: **Given** Orca returned a branch with own commits or another head, **When** the result is verified, **Then** exit 3, nothing renamed or removed
- `worktree-provider-orca-git#AC-4`: **Given** the runtime is unreachable or `worktree_provider: git`, **When** a worktree is created, **Then** `git worktree add -b <branch> <root>/<branch with / as -> <base>` is used and the fallback reason is logged
- `worktree-provider-orca-git#AC-5`: **Given** a worktree created by either provider, **When** it is removed, **Then** removal goes through the same provider after an `--is-ancestor` check
- Edge cases: `none` in the story; see `worktree-provider-orca-git#EC-1..3` below (added by the plan, not verbatim).
- `worktree-provider-orca-git#EC-1`: Orca returns a branch that already equals the requested name (no rename needed) -> verified and returned without `git branch -m`
- `worktree-provider-orca-git#EC-2`: the target worktree path already exists (git provider) -> exit 3, nothing created
- `worktree-provider-orca-git#EC-3`: removal of a branch that is not an ancestor of the target -> exit 3, worktree and branch kept

### start-topic-branch

- `start-topic-branch#AC-1`: **Given** `--type feature --name git-workflow --intent git-workflow-87d7fac1` and a reachable remote, **When** it runs, **Then** `git fetch`, topic from `<remote>/dev`, topic worktree, inception branch `feature/git-workflow--inception--git-workflow-87d7fac1` and worktree
- `start-topic-branch#AC-2`: **Given** `--type hotfix`, **When** it runs, **Then** the topic is created from `<remote>/main`
- `start-topic-branch#AC-3`: **Given** an existing topic branch, inception branch or worktree path, **When** it runs, **Then** exit 3, nothing created
- `start-topic-branch#AC-4`: **Given** fetch fails, **When** it runs, **Then** exit 5, nothing created
- `start-topic-branch#AC-5`: **Given** success, **When** it completes, **Then** the `git:` block of `requirements.md` and a git event in `inception-log.md` are written in the inception worktree
- `start-topic-branch#EC-1`: the inception branch cannot be created after the topic branch and its worktree exist -> the topic branch and worktree created by this run are removed (provider `remove`, ancestor check passes: no own commits), exit 3 with the cause; nothing created remains
- `start-topic-branch#EC-2`: `--type release` or an invalid `--type` / `--name` -> exit 2 (usage); `topic start` creates `feature`, `fix` and `hotfix` topics only (release branches belong to FR-12)

### start-stage-and-bolt-branches

- `start-stage-and-bolt-branches#AC-1`: **Given** a planned bolt whose `requires_bolts` all have `integrated_commit` contained in the topic branch, **When** `bolt start` runs, **Then** branch and worktree created from the topic tip; `git.base_commit` = that tip
- `start-stage-and-bolt-branches#AC-2`: **Given** a required bolt not integrated, **When** `bolt start` runs, **Then** exit 3 naming every missing bolt
- `start-stage-and-bolt-branches#AC-3`: **Given** a bolt already started (recorded branch exists), **When** `bolt start` runs, **Then** exit 3 with the recorded branch and worktree
- `start-stage-and-bolt-branches#AC-4`: **Given** `stage start --intent <id> --stage operations`, **When** it runs, **Then** `operations_branch` is recorded in `requirements.md`
- `start-stage-and-bolt-branches#EC-1`: `stage start --stage inception` for an intent whose inception branch is already recorded -> exit 3 with the recorded branch and worktree
- `start-stage-and-bolt-branches#EC-2`: `bolt start` for an unknown bolt id, a legacy intent without `git:` in `requirements.md`, or a bolt whose hash differs from its intent -> exit 3 naming the cause (see `follow-up-worktrees#AC-1`)

### record-git-state

- `record-git-state#AC-1`: **Given** a branch is created, **When** state is recorded, **Then** `requirements.md` keys `topic_branch`, `base_branch`, `topic_worktree`, `inception_branch`, `operations_branch` or `bolt.md` keys `provider`, `branch`, `worktree`, `base_commit`, `integrated_commit` are set
- `record-git-state#AC-2`: **Given** frontmatter with other keys and comments, **When** the block is written, **Then** other keys are unchanged and the write is atomic
- `record-git-state#AC-3`: **Given** branch creation or integration, **When** it completes, **Then** a row is appended to the git events table of `inception-log.md` or `construction-log.md`
- `record-git-state#EC-1`: the log has no git events table yet -> the table `| Timestamp | Event | Branch | Worktree | Commit |` is created with the row, existing content unchanged

### gate-init-base-commit

- `gate-init-base-commit#AC-1`: **Given** `bolt.md` with `git.base_commit` and `git.branch`, HEAD descends from it on that branch, **When** `aidlc-gate init` runs, **Then** the loop state `base_commit` equals `git.base_commit`
- `gate-init-base-commit#AC-2`: **Given** HEAD does not descend from `git.base_commit` or the current branch differs from `git.branch`, **When** init runs, **Then** init refuses with the reason (gate exit FAIL)
- `gate-init-base-commit#AC-3`: **Given** `bolt.md` without `git:`, **When** init runs, **Then** behavior is unchanged (`HEAD`)
- `gate-init-base-commit#EC-1`: `git:` without `base_commit` or `branch` (partial block), a `base_commit` that is not an object of the repository, or a detached HEAD -> AC-2 refusal for a missing object and a detached HEAD, legacy behavior for a block without `base_commit`

### report-git-status

- `report-git-status#AC-1`: **Given** an intent with topic, integrated and unmerged bolts, **When** `status` runs, **Then** each branch is listed with provider, worktree and state `integrated`, `unmerged` or `missing`
- `report-git-status#AC-2`: **Given** a recorded worktree path that no longer exists, **When** it runs, **Then** it is reported as `missing`
- `report-git-status#AC-3`: **Given** a legacy intent without `git:`, **When** it runs, **Then** it is reported as `legacy`
- `report-git-status#AC-4`: **Given** `--json`, **When** it runs, **Then** the same data as JSON
- `report-git-status#EC-1`: `--intent` of an unknown intent -> exit 3; no `--intent` -> every intent of `memory-bank/intents/` in the current tree

### follow-up-worktrees (deferred findings of git-cli-foundation-87d7fac1)

- `follow-up-worktrees#AC-1` (f-317b69814cc9, call-contract-mismatch): **Given** a bolt id that ends with an 8-hex hash different from the hash of its intent, **When** `bolt start` builds the work branch name, **Then** it is refused (exit 3, "bolt <id> does not belong to intent <intent>") and no name mixing two intents is produced. Implemented in the start command through `boltSegment`; `buildBranchName` is not changed
- `follow-up-worktrees#AC-2` (f-e3ab839a971a, call-contract-mismatch): **Given** `id check --kind bolt` with a hashed bolt id and `--intent` whose hash differs from the hash of the bolt id, **When** it runs, **Then** exit 2 (usage) naming both hashes instead of a false `free`
- `follow-up-worktrees#AC-3` (f-a288b28cc461 and f-3738189c14af, overbroad-match): **Given** a hashed bolt id, **When** `id check --kind bolt` matches branch names, **Then** a branch is the work branch of the bolt only when it classifies as `work` with stage `construction`, segment = the bolt id without hash, and an intent segment that ends with the bolt hash (with `--intent`: equal to it); a topic, inception or operations branch whose name contains the segment is not reported, with or without `--intent`
- `follow-up-worktrees#AC-4` (f-e3ab839a971a, f-a288b28cc461, f-3738189c14af: match through the recorded `git:` blocks): **Given** the `bolt.md` of the checked bolt in the current tree, in `<remote>/<base>` or in a branch tree carries `git.branch`, **When** `id check --kind bolt` runs, **Then** that recorded branch (local, remote-tracking or worktree) is reported as a location by exact name, in addition to AC-3
- `follow-up-worktrees#AC-5` (f-92f282e81176, invalid-input-accepted): **Given** a `base_branch`, `remote`, topic name or work branch name that `git check-ref-format --branch` refuses (trailing `/`, `..`, `//`, `.lock` suffix, trailing `.`), **When** `topic start`, `stage start` or `bolt start` would create a branch, **Then** the command refuses before any git side effect: exit 7 for a configuration value (naming the key), exit 3 for a derived branch name
- `follow-up-worktrees#AC-6` (f-ca1ab151fcf2, unhandled-empty): **Given** `git fetch --prune` exits non-zero with empty stderr, **When** `id check` builds the warning, **Then** the reason is `exit <status>` (or the signal), never an empty string
- `follow-up-worktrees#AC-7` (f-21447edfd989, scope-creep): **Given** `id check --no-fetch`, **When** it runs, **Then** it emits the common warning `git fetch --prune <remote> skipped (--no-fetch), remote state may be stale`, and a failed fetch emits `git fetch --prune <remote> failed (<reason>), remote state may be stale`; both through one function, one format; the status of a skipped fetch stays as computed from the other sources (`free` remains exit 0), because the flag is explicit and opt-in

## Scope

Profile: `ts`

- `production_globs`: profile default `integrations/specsmd/src/**/*.ts`. Files outside the globs written by this bolt
  (reviewed as part of the diff): `integrations/specsmd/package.json` is not changed; `bin/aidlc-git` is unchanged.
- `test_globs`: profile defaults (`integrations/specsmd/**/*.test.ts`, `testdata/**`, `**/test-helpers.*`, `test/**`,
  `vitest.config.*`). Test data of this bolt: `integrations/specsmd/testdata/git-cli-worktrees-87d7fac1/**` if needed.
- `owned_paths` extension requested at CP-A (the current list does not cover the files below; see "Loop Overrides"):
  `integrations/specsmd/src/git/cli.ts`, `integrations/specsmd/src/git/cli.test.ts`,
  `integrations/specsmd/src/git/test-helpers.ts`, `integrations/specsmd/src/git/ids/check.ts`,
  `integrations/specsmd/src/git/ids/check.test.ts`, `integrations/specsmd/src/git/ids/check-findings.test.ts`.
- `stub_files` (the interfaces the tests compile against; each stub throws `NotImplementedError`):
  - `integrations/specsmd/src/git/worktree/types.ts` (types and interfaces only, no stub body)
  - `integrations/specsmd/src/git/worktree/refs.ts`
  - `integrations/specsmd/src/git/worktree/git-provider.ts`
  - `integrations/specsmd/src/git/worktree/orca-client.ts`
  - `integrations/specsmd/src/git/worktree/orca-provider.ts`
  - `integrations/specsmd/src/git/worktree/select.ts`
  - `integrations/specsmd/src/git/state/git-state.ts`
  - `integrations/specsmd/src/git/state/git-events.ts`
  - `integrations/specsmd/src/git/commands/start-context.ts`
  - `integrations/specsmd/src/git/commands/start.ts`
  - `integrations/specsmd/src/git/commands/status.ts`
  - `integrations/specsmd/src/git/cli.ts` (registers `topic`, `stage`, `bolt`, `status`; empty registration first)
  - `integrations/specsmd/src/git/ids/check.ts` (follow-up behaviors)
  - `integrations/specsmd/src/gate/loop/commands-lifecycle.ts` (no stub; the change is limited to the base commit)
- Public interfaces touched:
  - `aidlc-git topic start --type feature|fix|hotfix --name <name> --intent <intent-id>`
  - `aidlc-git stage start --intent <intent-id> --stage inception|operations`
  - `aidlc-git bolt start <bolt-id>`
  - `aidlc-git status [--intent <intent-id>] [--json]`; JSON `result`: `{ intents: [{ intent, legacy, topic, inception,
    operations, bolts: [{ bolt, provider, branch, worktree, base_commit, integrated_commit, state }] }] }`, `state` ∈
    `integrated | unmerged | missing | legacy`
  - `WorktreeProvider { name: "orca" | "git"; create(request): Promise<WorktreeRecord>; remove(record, options):
    Promise<void>; list(): Promise<WorktreeEntry[]> }`; `WorktreeRecord { provider, branch, worktree, base_commit }`;
    `OrcaClient { status(): Promise<{ reachable: boolean; reason?: string }>; create(options): Promise<OrcaWorktree>;
    remove(path): Promise<void>; list(): Promise<OrcaWorktree[]> }` (real client executes `orca` with argv; `FakeOrca`
    in `src/git/worktree/test-helpers.ts`)
  - `selectProvider({ config, orca, root })` → `{ provider, fallback?: string }`
  - `assertRefName(name, what)` (`git check-ref-format --branch`)
  - state: `readGitBlock(file)`, `writeGitBlock(file, patch)`, `appendGitEvent(logFile, event)`
  - `checkId(...)` unchanged signature; behavior of AC-2..AC-7 of the follow-ups
  - File formats: `git:` blocks of `requirements.md` and `bolt.md` (FR-14), git events table of the logs
  - `aidlc-gate init`: `base_commit` of `state.json` from `bolt.md` `git.base_commit`

## Planned Traceability

Test names are fixed by the test author in `vc-02-test-plan.md`; files are planned.

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `worktree-provider-orca-git#AC-1` | `src/git/worktree/orca-provider.test.ts` :: create calls orca with name, base, parent | FakeOrca records argv |
| `worktree-provider-orca-git#AC-2` | `src/git/worktree/orca-provider.test.ts` :: renames the Orca branch | real git in a temporary repository |
| `worktree-provider-orca-git#AC-3` | `src/git/worktree/orca-provider.test.ts` :: own commits / other head -> exit 3, no rename | |
| `worktree-provider-orca-git#AC-4` | `src/git/worktree/git-provider.test.ts`, `select.test.ts` :: git worktree add, fallback reason | |
| `worktree-provider-orca-git#AC-5` | `src/git/worktree/git-provider.test.ts`, `orca-provider.test.ts` :: remove via the same provider after is-ancestor | |
| `worktree-provider-orca-git#EC-1..3` | same files | |
| `start-topic-branch#AC-1..5`, `#EC-1..2` | `src/git/commands/start.test.ts` :: topic start | temporary repository, bare local remote, FakeOrca and git provider |
| `start-stage-and-bolt-branches#AC-1..4`, `#EC-1..2` | `src/git/commands/start.test.ts` :: bolt start / stage start | |
| `record-git-state#AC-1..3`, `#EC-1` | `src/git/state/git-state.test.ts`, `git-events.test.ts` | byte-level checks of unchanged keys and comments |
| `gate-init-base-commit#AC-1..3`, `#EC-1` | `src/gate/loop/commands-lifecycle.test.ts` :: init with git block | existing gate tests stay green |
| `report-git-status#AC-1..4`, `#EC-1` | `src/git/commands/status.test.ts` | |
| `follow-up-worktrees#AC-1` | `src/git/commands/start.test.ts` :: foreign hash refused | |
| `follow-up-worktrees#AC-2..4` | `src/git/ids/check-worktrees-findings.test.ts` :: `id check` matching | new file (extension of owned paths) |
| `follow-up-worktrees#AC-5` | `src/git/worktree/refs.test.ts`, `start.test.ts` :: ref name refusals | |
| `follow-up-worktrees#AC-6..7` | `src/git/ids/check-worktrees-findings.test.ts` :: fetch warnings | |

No criterion is `manual`: Orca is covered by `FakeOrca`; the real `orca` binary is not called by any test. The
contract of the real client (argv, JSON shape of `orca worktree create --json`) is checked by a unit test with a fake
`exec`. A smoke run against the real runtime is left to the human and listed at CP-C as a residual risk.

## Properties

- `worktree-provider-orca-git#AC-5`: For any branch that is not an ancestor of the target, removal through either provider SHALL refuse and leave the worktree and the branch in place.
- `record-git-state#AC-2`: For any frontmatter with arbitrary other keys and comments, writing the `git:` block SHALL leave the bytes of every other key and comment unchanged.
- `follow-up-worktrees#AC-5`: For any string that `git check-ref-format --branch` refuses, `assertRefName` SHALL throw before any git side effect.
- `follow-up-worktrees#AC-3`: For any topic, stage and intent, a branch that does not have the shape `<topic>--construction--<segment>--<intent>` SHALL NOT be reported as the work branch of a hashed bolt.

## Security Surface

- Entry points: CLI arguments (`--type`, `--name`, `--intent`, `--stage`, `<bolt-id>`); `memory-bank/git.yaml`
  (`base_branch`, `remote`, `worktree_root`, `worktree_provider`); frontmatter of `requirements.md` and `bolt.md`
  (`git.topic_branch`, `git.branch`, `git.worktree`, `requires_bolts`, `intent`); JSON output of `orca`.
- Trust boundaries: ids and names are validated (`assertIdentifier`, `buildBranchName`, `assertRefName`) before any
  git or Orca call; recorded paths and branch names read from frontmatter are untrusted when used for removal or
  status; the `orca` output is untrusted and verified against git after every create.
- Sinks: `git worktree add/remove`, `git branch -m`, `git fetch`, `orca worktree create/rm` (argv only, no shell,
  `--` before positional ref arguments), file writes (`git:` blocks, logs; atomic), path building from the branch
  name and `worktree_root` (no escape from the root: `..` and absolute segments are refused).
- Destructive operations: worktree removal and branch deletion only after `merge-base --is-ancestor`; a failed
  `topic start` removes only what it created and only when its branch has no own commits.

## Loop Overrides

| Key | Value | Reason |
|-----|-------|--------|
| `owned_paths` of `bolt.md` | extended with `src/git/cli.ts`, `src/git/cli.test.ts`, `src/git/test-helpers.ts`, `src/git/ids/check.ts`, `src/git/ids/check.test.ts`, `src/git/ids/check-findings.test.ts`, `src/git/ids/check-worktrees-findings.test.ts` | commands must be registered in `gitCliSpec` (`cli.ts`) and run through the shared runner (`test-helpers.ts`); the deferred findings f-21447edfd989, f-ca1ab151fcf2, f-e3ab839a971a, f-a288b28cc461, f-3738189c14af live in `ids/check.ts`; existing foundation tests of the changed behavior are updated in place by the test author before the lock (procedural, reported at CP-B) |

No other override: `max_rounds` 3, coverage thresholds 0.8 / 0.75 of the project file.

## Domain Model

- WorktreeRecord: `provider`, `branch`, `worktree` (actual path), `base_commit`; produced by a provider after
  verification, never from the request alone.
- Invariant: after any provider `create`, the branch named in the record is checked out at `worktree`, its head equals
  `base_commit` and it has no own commits.
- Invariant: the local base branch is never checked out, reset or fast-forwarded by a start command.
- Invariant: a failed start leaves the repository as before (created pieces removed, or nothing created).
- Decisions of the plan (recommended, confirmed at CP-A):
  - the topic tip for `bolt start` is the local topic branch head (`refs/heads/<git.topic_branch>`), read from the
    recorded `git.topic_branch` of `requirements.md` at that tip, never from the current branch name;
  - `bolt start` writes the `git:` block of `bolt.md` and the git event of `construction-log.md` in the new bolt
    worktree (uncommitted; the commit belongs to the commit command of git-cli-commits-87d7fac1); `topic start` does
    the same for `requirements.md` and `inception-log.md` in the inception worktree;
  - "bolt already started" is detected by the recorded `git.branch` (when `bolt.md` at the topic tip has one) or by
    the constructed work branch name existing as a local or remote-tracking branch or as a worktree branch;
  - a failed Orca `create` (runtime reachable, command exits non-zero, nothing created) falls back to the git provider
    with the reason logged, like an unreachable runtime; a successful create that fails verification is exit 3 and
    never falls back (AC-3);
  - provider order for the git provider path: `<worktree_root ?? parent of the current work tree>/<branch with / as ->`.

## Prior Decisions

`memory-bank/standards/decision-index.md` does not exist. Decisions that constrain this bolt: `CLAUDE.md` sections 3-5
and 7, intent requirements A1, A2, A3, A9, A11, A12 and R10, the exit-code table `GIT_EXIT` (REFUSED 3, INCOMPLETE 5,
CONFIG 7), the A1 rule that the `/` to `-` directory rule applies to the git provider only, and the CP-C dispositions of
git-cli-foundation-87d7fac1 (deferred findings listed above).
