---
id: configurable-target-branch
unit: git-model
intent: parallelisation-44ef99e2
status: complete
priority: must
created: 2026-10-19T18:15:00.000Z
assigned_bolt: git-model-branches-44ef99e2
implemented: true
---

# Story: configurable-target-branch

## User Story

**As a** developer
**I want** the branch that my topic branch goes to to be a project setting with a per-intent override
**So that** a hotfix can target `main` and a feature can target another feature branch, and `intent finish` and the
MR text use that branch

## Acceptance Criteria

- [ ] **Given** `memory-bank/git.yaml` without `target_branch` and without `base_branch`, **When**
  `aidlc-git intent start --intent <id>` runs, **Then** the recorded `git.target_branch` is `dev`
- [ ] **Given** `target_branch: main` in `memory-bank/git.yaml`, **When** `intent start --intent <id>` runs, **Then**
  the recorded `target_branch` is `main`; **When** `intent start --intent <id> --target feature/other` runs, **Then**
  the recorded `target_branch` is `feature/other`
- [ ] **Given** the current branch `feature/x`, **When** `intent start --intent <id> --target feature/x` runs, or
  `git.yaml` sets `target_branch: feature/x`, **Then** the command exits 3 with "target branch equals the topic
  branch" and writes nothing
- [ ] **Given** a target that exists neither as `refs/heads/<target>` nor as `refs/remotes/<remote>/<target>`,
  **When** `intent start` runs, **Then** it exits 3 naming the missing branch and writes nothing
- [ ] **Given** an intent with `target_branch: feature/other` while `git.yaml` has `target_branch: dev`, **When**
  `aidlc-git pr prepare --intent <id> --no-fetch` and `aidlc-git intent finish <id> --no-fetch` run in the topic
  worktree, **Then** the change list is computed from `origin/feature/other..HEAD`, the MR/PR text names
  `feature/other` as the target, and `origin/dev` is not read
- [ ] **Given** an intent whose `git:` block has no `target_branch`, **When** `pr prepare` or `intent finish` runs,
  **Then** the project `target_branch` is used
- [ ] **Given** `git.yaml` with only the old key `base_branch: dev`, **When** any `aidlc-git` command loads the config,
  **Then** `target_branch` is `dev`; **Given** both keys with different values or a `target_branch` that is not a valid
  ref name, **Then** the command exits 7 naming the key
- [ ] **Given** the project default, **When** `aidlc-git config init` writes a new `git.yaml`, **Then** it contains
  `target_branch: dev` and no `base_branch`

## Technical Notes

- Config loader: `integrations/specsmd/src/git/config/config.ts:39` (`base_branch` field), `:73` (default), `:397-419`
  (known keys and parsing), `:506` (result). Rename to `target_branch`, keep `base_branch` as a read alias.
  Ref-name validation as in `start-context.ts:57` (`assertConfigRefName`).
- `pr prepare` and `intent finish` share `runTopicFile` (`src/git/commands/topic-file.ts:110-140`), which today uses
  `config.base_branch` and ignores the intent's block (`topic-file.ts:127`); switch to `git.target_branch` of the
  intent with the project value as fallback. `runFinishChecks` receives the same value (`base` parameter).
- `config init` writer: `src/git/commands/config-init.ts:99`.
- Other users of `base_branch` (`flow.ts:74,202`, `publish.ts:153`, `ids/check.ts:343`, `status.ts:264`) read the
  renamed field; the release and hotfix flows keep their semantics.
- `memory-bank/git.yaml` of this repository is updated by `methodology-docs`; the alias keeps it working until then.

## Dependencies

### Requires
- intent-start-on-current-branch

### Enables
- upstream-sync-policy
- git-block-migration

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| `--target` is a protected branch other than the default (`main`) | Accepted |
| `--target` is a `bolt/<bolt-id>` branch | Exit 3: a bolt branch cannot be a target |
| `--target` exists only on the remote | Accepted; `refs/remotes/<remote>/<target>` is used for ranges |
| Target branch deleted after the intent started | `pr prepare` / `intent finish` exit 3 naming the missing `<remote>/<target>` |
| `--target` with a leading `-` or `..` | Exit 2 (invalid ref name), nothing written |

## Out of Scope

- A command to change the target of a started intent (the block can be edited by the developer)
- Push and MR/PR publication
- Changes to `release` and `hotfix` flows beyond reading the renamed key
