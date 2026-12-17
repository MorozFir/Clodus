---
id: git-cli-delivery-87d7fac1
unit: git-cli
intent: git-workflow-87d7fac1
type: tdd-verified-construction-bolt
status: complete
stories:
  - finish-intent-gate
  - prepare-and-publish-pr
  - release-and-hotfix-flow
  - init-git-config
created: 2026-10-09T11:50:00.000Z
started: 2026-10-10T23:40:00.000Z
work_branch: feature/git-workflow--construction--git-cli-delivery--git-workflow-87d7fac1
completed: "2026-10-11T01:13:05Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-10T23:52:00.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-10-11T00:30:00.000Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-10-11T01:10:00.000Z
    artifact: vc-03-implementation-notes.md
  - name: verify
    completed: 2026-10-11T03:10:00Z
    artifact: review-findings.md
  - name: report
    completed: 2026-10-11T03:25:00Z
    artifact: vc-04-verification-report.md
requires_bolts:
  - git-cli-commits-87d7fac1
enables_bolts:
  - git-guards-repo-hooks-87d7fac1
  - git-skill-wiring-skills-87d7fac1
requires_units: []
blocks: true
complexity:
  avg_complexity: 2
  avg_uncertainty: 1
  max_dependencies: 2
  testing_scope: 2
executor: sonnet
owned_paths:
  - integrations/specsmd/src/git/finish/**
  - integrations/specsmd/src/git/commands/finish*.ts
  - integrations/specsmd/src/git/commands/pr*.ts
  - integrations/specsmd/src/git/commands/publish*.ts
  - integrations/specsmd/src/git/commands/release*.ts
  - integrations/specsmd/src/git/commands/hotfix*.ts
  - integrations/specsmd/src/git/commands/config*.ts
  - integrations/specsmd/src/bin/aidlc-git.ts
  - integrations/specsmd/testdata/git-cli-delivery-87d7fac1/**
  - integrations/specsmd/src/git/commands/integrate*.ts
  - integrations/specsmd/src/git/config/config.ts
  - integrations/specsmd/src/git/config/config.test.ts
  - integrations/specsmd/src/git/cli.ts
  - integrations/specsmd/src/git/cli.test.ts
  - integrations/specsmd/src/git/test-helpers.ts
verification:
  stub_files:
    - integrations/specsmd/src/git/finish/checks.ts
    - integrations/specsmd/src/git/finish/pull-request-file.ts
    - integrations/specsmd/src/git/finish/semver.ts
    - integrations/specsmd/src/git/finish/publish-plan.ts
    - integrations/specsmd/src/git/commands/finish.ts
    - integrations/specsmd/src/git/commands/pr.ts
    - integrations/specsmd/src/git/commands/publish.ts
    - integrations/specsmd/src/git/commands/release.ts
    - integrations/specsmd/src/git/commands/hotfix.ts
    - integrations/specsmd/src/git/commands/config-init.ts
    - integrations/specsmd/src/git/config/config.ts
    - integrations/specsmd/src/git/cli.ts
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

# Bolt: git-cli-delivery-87d7fac1

## Overview

Intent finish gate, MR/PR preparation, confirmed publish, release and hotfix flows.

## Objective

Deliver the stories below as specified in `memory-bank/intents/git-workflow-87d7fac1/requirements.md`; touch only the owned paths
listed in the frontmatter. Executor profile: `sonnet`. The `git:` block is written by `aidlc-git bolt start` once
that command exists; until then the work branch follows `CLAUDE.md` section 3 and FR-4.

## Stories Included

- **finish-intent-gate**: `aidlc-git intent finish <intent-id>` to refuse an incomplete intent and prepare the MR/PR to `dev` (Must, FR-10)
- **prepare-and-publish-pr**: `aidlc-git pr prepare` and `aidlc-git publish --confirm` (Must, FR-11)
- **release-and-hotfix-flow**: `release start|finish` and `hotfix start|finish` (Should, FR-12)

- **init-git-config**: `aidlc-git config init` to write a validated `memory-bank/git.yaml` including the `commit:` rules (Must, FR-21, FR-19)

## Expected Outputs

- `integrations/specsmd/src/git/finish/**`
- `integrations/specsmd/src/git/commands/finish*.ts`
- `integrations/specsmd/src/git/commands/pr*.ts`
- `integrations/specsmd/src/git/commands/publish*.ts`
- `integrations/specsmd/src/git/commands/release*.ts`
- `integrations/specsmd/src/git/commands/hotfix*.ts`
- `integrations/specsmd/src/bin/aidlc-git.ts`
- `integrations/specsmd/testdata/git-cli-delivery-87d7fac1/**`

## Dependencies

### Bolt Dependencies (within intent)

- **git-cli-commits-87d7fac1** (Required): Planned

### Unit Dependencies (cross-unit)

- None

### Enables

- git-guards-repo-hooks-87d7fac1
- git-skill-wiring-skills-87d7fac1
