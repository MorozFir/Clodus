---
id: intent-start-on-current-branch
unit: git-model
intent: parallelisation-44ef99e2
status: complete
priority: must
created: 2026-10-19T18:15:00.000Z
assigned_bolt: git-model-branches-44ef99e2
implemented: true
---

# Story: intent-start-on-current-branch

## User Story

**As a** developer who starts an intent in a terminal
**I want** `aidlc-git intent start` to adopt the branch checked out in that terminal as the topic branch, and to create
`<type>/<name>` only when I am on a protected branch
**So that** an intent can start on a branch I created myself, and the coordinator terminal stays on the topic branch

## Acceptance Criteria

- [ ] **Given** a temporary repository with protected branches `main` and `dev` and the current worktree on an existing
  branch `feature/x` with no `git:` block for intent `x-1234abcd`, **When**
  `aidlc-git intent start --intent x-1234abcd` runs in that worktree, **Then** it exits 0, the output of
  `git for-each-ref refs/heads` and `git worktree list --porcelain` is unchanged, and
  `memory-bank/intents/x-1234abcd/requirements.md` of the current worktree has the `git:` block
  `{schema: aidlc-git-state/v2, topic_branch: feature/x, target_branch: <target>, topic_worktree: <real path of the worktree>}`
  with no other key (no `base_branch`, `provider`, `inception_*`, `operations_*`)
- [ ] **Given** the current worktree on `dev`, **When**
  `aidlc-git intent start --intent x-1234abcd --type feature --name y` runs, **Then** it exits 0, branch `feature/y`
  exists with its tip equal to the `dev` HEAD before the call, `git symbolic-ref HEAD` of the current worktree prints
  `refs/heads/feature/y`, no worktree is added, and the recorded `topic_branch` is `feature/y`
- [ ] **Given** the current worktree on `dev`, **When** `aidlc-git intent start --intent x-1234abcd` runs without
  `--type`/`--name`, **Then** it exits 2 with a message that names `--type feature|fix|hotfix --name <kebab-name>`, and
  no branch or file is created
- [ ] **Given** the current worktree on a non-protected branch, **When** `--type` or `--name` is passed, **Then** the
  command exits 2 with a message that the current branch is adopted and these options apply only on a protected
  branch; nothing is written
- [ ] **Given** the current worktree on `dev`, **When** `--type release`, a non-kebab `--name`, or a `<type>/<name>`
  that already exists locally is passed, **Then** the command exits 2 for the invalid type or name and 3 for the
  existing branch, and no branch or file is created
- [ ] **Given** a detached `HEAD`, a current branch `bolt/<bolt-id>`, or a current branch that the branch name rules
  classify as invalid (for example `wip`), **When** `intent start` runs, **Then** it exits 3 with the reason and the
  accepted forms (`feature/<name>`, `fix/<name>`, `hotfix/<name>`), and nothing is written
- [ ] **Given** an intent whose `requirements.md` already holds a v2 `git:` block, **When** `intent start` runs again
  on the same topic branch, **Then** it exits 0 reporting "already started" and the file is byte-identical; **When** it
  runs on another branch, **Then** it exits 3 naming the recorded topic branch
- [ ] **Given** the old command, **When** `aidlc-git topic start --type feature --name y --intent x-1234abcd` runs,
  **Then** it exits 2 with a message that names `aidlc-git intent start`, and no branch, worktree or file is created

## Technical Notes

- Replaces `runTopicStart` (`integrations/specsmd/src/git/commands/start.ts:74-171`), which creates topic and
  inception branches and worktrees and refuses an existing topic branch (`start.ts:106-110`). The new command goes
  under the existing `intent` command group (`src/git/commands/finish.ts:10`, `name: "intent"`); `topic start` stays
  registered only to print the usage error.
- Type and name rules as today: `TOPIC_TYPES` (`start.ts:36`), `validateSlug`, `assertRefName`; classification of the
  adopted branch through `classifyBranchName` (`src/git/rules/branch-names.ts:94-156`, kinds `topic`/`hotfix`).
  Protected names from `config.protected_branches` (`memory-bank/git.yaml`).
- Branch creation in the current worktree: `git switch -c <type>/<name>` (no worktree provider call), so the
  coordinator terminal is on the topic branch afterwards. A `hotfix/<name>` is created only from `main`, as the
  hotfix base today (`start.ts:98`).
- The block is written with `writeGitBlock` (`src/git/state/git-state.ts:73-87`); the file is created when absent. The
  schema marker `aidlc-git-state/v2` is shared with `git-block-migration`.
- `target_branch` resolution is defined in `configurable-target-branch`.
- Tests use temporary git repositories (`src/git/test-helpers.ts`).

## Dependencies

### Requires
- None

### Enables
- configurable-target-branch
- remove-stage-branches
- short-bolt-branches
- session-bolt-on-topic

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Adopted branch has uncommitted changes | Allowed; nothing is committed, the block is written to the work tree |
| `--type hotfix` while on `dev` | Exit 3: hotfix branches start from `main` |
| Current branch is an old work branch `<topic>--<stage>--...` | Exit 3: a work branch cannot be a topic branch |
| Intent id with an invalid format | Exit 2 before any git call |
| Two worktrees on different branches start the same intent | The second one exits 3 when it sees the recorded block on its tree; a block on another branch is not searched |
| `requirements.md` is a symbolic link | Refused by `writeGitBlock` (exit 3), nothing written |

## Out of Scope

- Push of the topic branch and MR/PR creation (human actions)
- Skill and documentation text for the new command (`methodology-docs`)
- Release branches (`release start` keeps its flow)
