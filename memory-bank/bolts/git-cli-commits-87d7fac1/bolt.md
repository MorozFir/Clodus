---
id: git-cli-commits-87d7fac1
unit: git-cli
intent: git-workflow-87d7fac1
type: tdd-verified-construction-bolt
status: complete
stories:
  - render-message-templates
  - commit-stage-artifacts
  - integrate-work-branch
  - status-worktree-sources
created: 2026-10-09T11:50:00.000Z
started: 2026-10-10T19:58:00.000Z
work_branch: feature/git-workflow--construction--git-cli-commits--git-workflow-87d7fac1
completed: "2026-10-10T23:36:30Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-10T19:59:55.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-10-10T20:29:47.000Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-10-10T20:51:31.000Z
    artifact: vc-03-implementation-notes.md
  - name: verify
    completed: 2026-10-10T23:30:00.000Z
    artifact: review-findings.md
  - name: report
    completed: 2026-10-10T23:36:30.000Z
    artifact: vc-04-verification-report.md
requires_bolts:
  - git-cli-worktrees-87d7fac1
enables_bolts:
  - git-cli-delivery-87d7fac1
requires_units: []
blocks: true
complexity:
  avg_complexity: 2
  avg_uncertainty: 1
  max_dependencies: 2
  testing_scope: 2
executor: opus
owned_paths:
  - integrations/specsmd/src/git/messages/**
  - integrations/specsmd/src/git/commands/commit*.ts
  - integrations/specsmd/src/git/commands/integrate*.ts
  - integrations/specsmd/src/bin/aidlc-git.ts
  - integrations/specsmd/src/git/commands/status*.ts
  - integrations/specsmd/src/git/state/**
  - integrations/specsmd/testdata/git-cli-commits-87d7fac1/**
  - integrations/specsmd/src/git/cli.ts
  - integrations/specsmd/src/git/cli.test.ts
  - integrations/specsmd/src/git/test-helpers.ts
verification:
  stub_files:
    - integrations/specsmd/src/git/messages/changes.ts
    - integrations/specsmd/src/git/messages/diff.ts
    - integrations/specsmd/src/git/messages/templates.ts
    - integrations/specsmd/src/git/commands/commit.ts
    - integrations/specsmd/src/git/commands/commit-paths.ts
    - integrations/specsmd/src/git/commands/integrate.ts
    - integrations/specsmd/src/git/commands/integrate-resolve.ts
    - integrations/specsmd/src/git/cli.ts
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

# Bolt: git-cli-commits-87d7fac1

## Overview

Message templates, stage commits and `--no-ff` integration with safe cleanup and conflict handling.

## Objective

Deliver the stories below as specified in `memory-bank/intents/git-workflow-87d7fac1/requirements.md`; touch only the owned paths
listed in the frontmatter. Executor profile: `opus`. The `git:` block is written by `aidlc-git bolt start` once
that command exists; until then the work branch follows `CLAUDE.md` section 3 and FR-4.

## Stories Included

- **render-message-templates**: templates for stage, completion, inception and integration commits and MR/PR bodies (Must, FR-15)
- **commit-stage-artifacts**: `aidlc-git commit --intent <id> --stage <stage> [--bolt <id>] --summary <text>` (Must, FR-8)
- **integrate-work-branch**: `aidlc-git integrate --intent <id> (--stage <stage> | --bolt <id>)` (Must, FR-9)

- **status-worktree-sources**: `aidlc-git status` reads `git:` blocks from all worktrees and work-branch tips of the intent (Must, FR-13, FR-14)

## Expected Outputs

- `integrations/specsmd/src/git/messages/**`
- `integrations/specsmd/src/git/commands/commit*.ts`
- `integrations/specsmd/src/git/commands/integrate*.ts`
- `integrations/specsmd/src/bin/aidlc-git.ts`
- `integrations/specsmd/testdata/git-cli-commits-87d7fac1/**`

## Dependencies

### Bolt Dependencies (within intent)

- **git-cli-worktrees-87d7fac1** (Required): Planned

### Unit Dependencies (cross-unit)

- None

### Enables

- git-cli-delivery-87d7fac1
