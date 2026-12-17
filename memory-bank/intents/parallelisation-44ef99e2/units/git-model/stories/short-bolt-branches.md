---
id: short-bolt-branches
unit: git-model
intent: parallelisation-44ef99e2
status: complete
priority: must
created: 2026-10-19T18:15:00.000Z
assigned_bolt: git-model-branches-44ef99e2
implemented: true
---

# Story: short-bolt-branches

## User Story

**As a** coordinator running bolts concurrently
**I want** an isolated bolt to get a branch `bolt/<bolt-id>` and its own worktree, and the guards to accept that name
**So that** concurrent bolts are isolated with short branch names that carry no stage segment and no `--`

## Acceptance Criteria

- [ ] **Given** a started intent with topic `feature/x` and a planned bolt `<bolt-id>` on the topic tip, **When**
  `aidlc-git bolt start <bolt-id> --isolated` runs in the topic worktree, **Then** it exits 0, branch `bolt/<bolt-id>`
  exists with its tip equal to the topic tip, a worktree is created through the configured provider, and `bolt.md` in
  that worktree has the `git:` block
  `{schema: aidlc-git-state/v2, provider: <provider>, branch: bolt/<bolt-id>, worktree: <path>, base_commit: <topic tip>}`
  with no `integrated_commit` key
- [ ] **Given** `bolt_branches: always` in `memory-bank/git.yaml`, **When** `aidlc-git bolt start <bolt-id>` runs
  without `--isolated`, **Then** the result is the same as with `--isolated`
- [ ] **Given** `bolt_branches` absent, **When** the config is loaded, **Then** its value is `when-isolated`; **Given**
  any value other than `when-isolated` or `always`, **Then** every `aidlc-git` command exits 7 naming the key
- [ ] **Given** an existing branch `bolt/<bolt-id>`, **When** `bolt start <bolt-id> --isolated` runs, **Then** it exits
  3 "already started" naming the branch and the recorded worktree, and creates nothing
- [ ] **Given** `classifyBranchName`, **When** it classifies `bolt/<valid-bolt-id>`, **Then** the kind is `bolt`;
  **When** it classifies `bolt/`, `bolt/Bad_Id`, `bolt/a/b` or `bolt/a--b`, **Then** the kind is `invalid`; **When** it
  classifies an old work name `feature/x--construction--a-b--i-12345678`, **Then** the kind is still `work`
- [ ] **Given** the Bash guard, **When** a hook input runs `git switch -c bolt/<valid-bolt-id>`, **Then** the
  branch-name rule allows it; **When** it runs `git switch -c bolt/Bad_Id`, **Then** it is denied and the message
  lists `bolt/<bolt-id>` among the expected names; **Given** the repository git hooks, **When** a commit is made on
  `bolt/<valid-bolt-id>`, **Then** the branch check accepts it
- [ ] **Given** an existing branch `bolt/<bolt-id>`, **When**
  `aidlc-git id check --kind bolt --id <bolt-id> --intent <intent-id> --no-fetch` runs, **Then** it exits 4 (taken) and
  lists the branch; the name is built from the id, no id is parsed out of the branch name
- [ ] **Given** the isolated bolt worktree, **When** `aidlc-gate init --bolt <bolt-id>` runs there, **Then** it
  succeeds with the recorded `base_commit` as the loop base

## Technical Notes

- `runBoltStart` (`integrations/specsmd/src/git/commands/start.ts:310-441`) builds the old name with
  `buildBranchName({stage: "construction"})` (`start.ts:376-380`) and writes `integrated_commit: null`
  (`start.ts:413-422`); the new branch is `bolt/<bolt-id>`, length still checked against `name_max_length`.
- Builder and classifier: `src/git/rules/branch-names.ts:57-156`; add kind `bolt` validated with the kebab pattern
  (`KEBAB`, `:38`). Worktree directory name for the git provider: `worktreeDirName` (`:162`) gives `bolt-<bolt-id>`.
- Guards: Bash rule `checkBranchName` (`src/hook/git-rules.ts:2117-2152`) and `EXPECTED_NAMES` (`git-rules.ts:48-50`);
  repository git hook `branchProblem` (`src/hook/git-hook.ts:189-205`).
- Id check matcher parses old work names (`src/git/ids/check.ts:180-208`); for the new form it compares with
  `bolt/<id>` built from the id.
- Config key `bolt_branches` is added next to `bolt_integration` (`src/git/config/config.ts:45`, `:461-465`).
- Gate init accepts the record when `HEAD` is on `git.branch` and descends from `git.base_commit`
  (`src/gate/loop/commands-lifecycle.ts:80-133`); no change is expected there.

## Dependencies

### Requires
- intent-start-on-current-branch

### Enables
- session-bolt-on-topic
- single-merge-integration

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| `bolt/<bolt-id>` longer than `name_max_length` | Exit 3 naming the bolt id to shorten |
| Worktree path of the provider already exists | Exit 3, branch not created (as today, `assertPathsFree`) |
| Legacy bolt id without hash | Accepted; `bolt/<legacy-id>` |
| `--isolated` with `bolt_branches: always` | Same result, no warning |
| Branch `bolt` (no slash) created by hand | Classified `invalid` |

## Out of Scope

- Deciding when a bolt must be isolated (the scheduler of `bolt-execution` passes `--isolated`)
- Renaming existing old work branches (they are integrated or removed before migration)
