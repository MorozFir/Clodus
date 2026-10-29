---
id: git-workflow-docs-guides-87d7fac1
unit: git-workflow-docs
intent: git-workflow-87d7fac1
type: simple-construction-bolt
status: complete
stories:
  - git-workflow-guide
  - git-cli-reference
  - git-hooks-installation-guide
  - readme-git-workflow
created: 2026-10-09T11:50:00.000Z
started: 2026-10-11T12:23:00.000Z
work_branch: feature/git-workflow--construction--git-workflow-docs-guides--git-workflow-87d7fac1
completed: "2026-10-11T12:32:27Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-11T12:27:00.000Z
    artifact: implementation-plan.md
    approved_by: Egor Morozov (delegated)
  - name: implement
    completed: 2026-10-11T12:29:00.000Z
    artifact: implementation-walkthrough.md
    approved_by: Egor Morozov (delegated)
  - name: test
    completed: 2026-10-11T12:31:00.000Z
    artifact: test-walkthrough.md
    approved_by: Egor Morozov (delegated)
requires_bolts:
  - git-guards-repo-hooks-87d7fac1
  - git-skill-wiring-skills-87d7fac1
enables_bolts: []
requires_units:
  - git-cli
  - git-guards
  - git-skill-wiring
blocks: true
complexity:
  avg_complexity: 1
  avg_uncertainty: 1
  max_dependencies: 1
  testing_scope: 1
executor: sonnet
owned_paths:
  - docs/en/git/**
  - docs/ru/git/**
  - README.md
  - README.ru.md
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

# Bolt: git-workflow-docs-guides-87d7fac1

## Overview

Bilingual guides and README sections for the git workflow.

## Objective

Deliver the stories below as specified in `memory-bank/intents/git-workflow-87d7fac1/requirements.md`; touch only the owned paths
listed in the frontmatter. Executor profile: `sonnet`. The `git:` block is written by `aidlc-git bolt start` once
that command exists; until then the work branch follows `CLAUDE.md` section 3 and FR-4.

## Stories Included

- **git-workflow-guide**: a guide of the git lifecycle of an intent (Must, FR-20)
- **git-cli-reference**: a reference of every `aidlc-git` command and `git.yaml` key (Must, FR-20)
- **git-hooks-installation-guide**: a guide for the guard rules and repository hooks (Must, FR-20)
- **readme-git-workflow**: README sections for the git workflow and id format (Must, FR-20)

## Expected Outputs

- `docs/en/git/**`
- `docs/ru/git/**`
- `README.md`
- `README.ru.md`

## Dependencies

### Bolt Dependencies (within intent)

- **git-guards-repo-hooks-87d7fac1** (Required): Planned
- **git-skill-wiring-skills-87d7fac1** (Required): Planned

### Unit Dependencies (cross-unit)

- **git-cli**: required
- **git-guards**: required
- **git-skill-wiring**: required

### Enables

- None
