---
id: git-cli-worktrees-87d7fac1
unit: git-cli
intent: git-workflow-87d7fac1
type: tdd-verified-construction-bolt
status: complete
stories:
  - worktree-provider-orca-git
  - start-topic-branch
  - start-stage-and-bolt-branches
  - record-git-state
  - gate-init-base-commit
  - report-git-status
created: 2026-10-09T11:50:00.000Z
started: 2026-10-10T14:38:01.000Z
completed: "2026-10-10T19:52:13Z"
current_stage: null
work_branch: feature/git-workflow--construction--git-cli-worktrees--git-workflow-87d7fac1
stages_completed:
  - name: plan
    completed: 2026-10-10T14:58:00.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-10-10T17:45:00.000Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-10-10T18:10:00.000Z
    artifact: vc-03-implementation-notes.md
  - name: verify
    completed: 2026-10-10T19:50:00.000Z
    artifact: review-findings.md
  - name: report
    completed: 2026-10-10T19:52:13.000Z
    artifact: vc-04-verification-report.md
requires_bolts:
  - git-cli-foundation-87d7fac1
enables_bolts:
  - git-cli-commits-87d7fac1
requires_units: []
blocks: true
complexity:
  avg_complexity: 3
  avg_uncertainty: 2
  max_dependencies: 3
  testing_scope: 2
executor: opus
owned_paths:
  - integrations/specsmd/src/git/worktree/**
  - integrations/specsmd/src/git/state/**
  - integrations/specsmd/src/git/commands/start*.ts
  - integrations/specsmd/src/git/commands/status*.ts
  - integrations/specsmd/src/gate/loop/commands-lifecycle.ts
  - integrations/specsmd/src/gate/loop/commands-lifecycle.test.ts
  - integrations/specsmd/src/bin/aidlc-git.ts
  - integrations/specsmd/testdata/git-cli-worktrees-87d7fac1/**
  - integrations/specsmd/src/git/cli.ts
  - integrations/specsmd/src/git/cli.test.ts
  - integrations/specsmd/src/git/test-helpers.ts
  - integrations/specsmd/src/git/ids/check.ts
  - integrations/specsmd/src/git/ids/check.test.ts
  - integrations/specsmd/src/git/ids/check-findings.test.ts
  - integrations/specsmd/src/git/ids/check-worktrees-findings.test.ts
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

# Bolt: git-cli-worktrees-87d7fac1

## Overview

Worktree providers (Orca, git), topic, stage and bolt start, recorded `git:` state, the `aidlc-gate init` base commit and `status`.

## Objective

Deliver the stories below as specified in `memory-bank/intents/git-workflow-87d7fac1/requirements.md`; touch only the owned paths
listed in the frontmatter. Executor profile: `opus`. The `git:` block is written by `aidlc-git bolt start` once
that command exists; until then the work branch follows `CLAUDE.md` section 3 and FR-4.

## Stories Included

- **worktree-provider-orca-git**: worktrees created through Orca with a git fallback and verified after creation (Must, FR-5)
- **start-topic-branch**: `aidlc-git topic start` to create the topic branch, its worktree and the inception branch and worktree (Must, FR-6)
- **start-stage-and-bolt-branches**: `aidlc-git bolt start <bolt-id>` and `stage start --stage inception|operations` (Must, FR-7)
- **record-git-state**: `git:` blocks in `requirements.md` and `bolt.md` and git events in the logs (Must, FR-14)
- **gate-init-base-commit**: `aidlc-gate init` to use `git.base_commit` of `bolt.md` (Must, FR-14)
- **report-git-status**: `aidlc-git status [--intent <id>]` (Must, FR-13)

## Expected Outputs

- `integrations/specsmd/src/git/worktree/**`
- `integrations/specsmd/src/git/state/**`
- `integrations/specsmd/src/git/commands/start*.ts`
- `integrations/specsmd/src/git/commands/status*.ts`
- `integrations/specsmd/src/gate/loop/commands-lifecycle.ts`
- `integrations/specsmd/src/gate/loop/commands-lifecycle.test.ts`
- `integrations/specsmd/src/bin/aidlc-git.ts`
- `integrations/specsmd/testdata/git-cli-worktrees-87d7fac1/**`

## Dependencies

### Bolt Dependencies (within intent)

- **git-cli-foundation-87d7fac1** (Required): Planned

### Unit Dependencies (cross-unit)

- None

### Enables

- git-cli-commits-87d7fac1
