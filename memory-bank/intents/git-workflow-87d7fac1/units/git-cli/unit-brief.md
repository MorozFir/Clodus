---
unit: git-cli
intent: git-workflow-87d7fac1
phase: inception
status: complete
unit_type: cli
default_bolt_type: tdd-verified-construction-bolt
created: 2026-10-09T11:50:00.000Z
updated: 2026-10-09T11:50:00.000Z
---

# Unit Brief: git-cli

## Purpose

Deterministic CLI for every git operation of the AI-DLC lifecycle.

## Scope

### In Scope
- `aidlc-git` commands of R3 and FR-1, FR-2, FR-4 to FR-15, FR-19
- `memory-bank/git.yaml` and its schema
- `git:` blocks and log entries
- `aidlc-gate init` base commit

### Out of Scope
- Bash guard and repository hooks (git-guards)
- Skill and script patches (git-skill-wiring)
- Documentation (git-workflow-docs)

---

## Assigned Requirements

- FR-1
- FR-2
- FR-4
- FR-5
- FR-6
- FR-7
- FR-8
- FR-9
- FR-10
- FR-11
- FR-12
- FR-13
- FR-14
- FR-15
- FR-16
- FR-17
- FR-19
- FR-21

---

## Domain Concepts

### Key Entities
| Entity | Description | Attributes |
|--------|-------------|------------|
| GitConfig | `aidlc-git/v1` configuration | base_branch, protected_branches, remote, worktree_provider, worktree_root, bolt_integration, merge_strategy, pr_tool, name_max_length, commit_types, agent_mention_patterns |
| Id | intent / unit / bolt / story id | kind, slug, hash |
| BranchName | built or classified name | kind (topic, work, release, hotfix, protected), parts |
| WorktreeRecord | created worktree | provider, branch, path, base_commit |
| GitState | `git:` frontmatter block | requirements: topic_branch, base_branch, topic_worktree, inception_branch, operations_branch; bolt: provider, branch, worktree, base_commit, integrated_commit |

### Key Operations
| Operation | Description | Inputs | Outputs |
|-----------|-------------|--------|---------|
| id new / id check | generate and check ids | kind, slug, intent | id / free, taken, incomplete |
| topic start / stage start / bolt start | create branches and worktrees | ids, type, name | git state |
| commit / integrate | stage commits and merges | intent, stage, bolt | commit, integrated_commit |
| intent finish / pr prepare / publish | completion gate and MR/PR | intent | MR/PR file, push after confirm |
| release / hotfix / status | Gitflow and reporting | version, name | branches, tags, status |

---

## Technical Constraints

- `CLAUDE.md` in full: bilingual comments (EN then RU), no agent mentions in visible artifacts.
- argv-only subprocesses; tests on temporary repositories with a bare local remote; Orca behind a fake.
- Destructive git operations only after `git merge-base --is-ancestor`.

---

## Bolts

- git-cli-foundation-87d7fac1
- git-cli-worktrees-87d7fac1
- git-cli-commits-87d7fac1
- git-cli-delivery-87d7fac1

---

## Story Summary

- **Total Stories**: 21
- **Must Have**: 20
- **Should Have**: 1
- **Could Have**: 0

### Stories

- [ ] **cli-entrypoint-and-exit-codes**: an `aidlc-git` binary with subcommand dispatch, `--json`, logging and a dedicated exit-code table - Must - Planned
- [ ] **git-config-schema**: `memory-bank/git.yaml` (`aidlc-git/v1`) loaded, validated and merged with defaults - Must - Planned
- [ ] **generate-hashed-ids**: `aidlc-git id new` to generate intent and bolt ids per R10 - Must - Planned
- [ ] **check-id-uniqueness**: `aidlc-git id check` to report whether an id is free, taken or not fully checked - Must - Planned
- [ ] **build-and-validate-branch-names**: one function that builds branch names from ids and one pattern that validates any name - Must - Planned
- [ ] **validate-commit-messages**: one validator of commit messages - Must - Planned
- [ ] **worktree-provider-orca-git**: worktrees created through Orca with a git fallback and verified after creation - Must - Planned
- [ ] **start-topic-branch**: `aidlc-git topic start` to create the topic branch, its worktree and the inception branch and worktree - Must - Planned
- [ ] **start-stage-and-bolt-branches**: `aidlc-git bolt start <bolt-id>` and `stage start --stage inception|operations` - Must - Planned
- [ ] **record-git-state**: `git:` blocks in `requirements.md` and `bolt.md` and git events in the logs - Must - Planned
- [ ] **gate-init-base-commit**: `aidlc-gate init` to use `git.base_commit` of `bolt.md` - Must - Planned
- [ ] **report-git-status**: `aidlc-git status [--intent <id>]` - Must - Planned
- [ ] **render-message-templates**: templates for stage, completion, inception and integration commits and MR/PR bodies - Must - Planned
- [ ] **commit-stage-artifacts**: `aidlc-git commit --intent <id> --stage <stage> [--bolt <id>] --summary <text>` - Must - Planned
- [ ] **integrate-work-branch**: `aidlc-git integrate --intent <id> (--stage <stage> | --bolt <id>)` - Must - Planned
- [ ] **finish-intent-gate**: `aidlc-git intent finish <intent-id>` to refuse an incomplete intent and prepare the MR/PR to `dev` - Must - Planned
- [ ] **prepare-and-publish-pr**: `aidlc-git pr prepare` and `aidlc-git publish --confirm` - Must - Planned
- [ ] **release-and-hotfix-flow**: `release start|finish` and `hotfix start|finish` - Should - Planned
- [ ] **init-git-config**: `aidlc-git config init` to write a validated `memory-bank/git.yaml` including the `commit:` rules - Must - Planned
- [ ] **status-worktree-sources**: `aidlc-git status` reads `git:` blocks from all worktrees and work-branch tips - Must - Planned
- [ ] **deferred-findings-git-cli**: findings deferred by the git-cli bolts fixed before intent finish - Must - Planned
