---
id: git-guards-repo-hooks-87d7fac1
unit: git-guards
intent: git-workflow-87d7fac1
type: tdd-verified-construction-bolt
status: planned
stories:
  - repository-git-hooks
  - install-git-hooks
created: 2026-10-09T11:50:00Z
started: null
completed: null
current_stage: null
stages_completed: []
requires_bolts:
  - git-guards-bash-rules-87d7fac1
  - git-cli-delivery-87d7fac1
enables_bolts:
  - git-workflow-docs-guides-87d7fac1
requires_units: []
blocks: true
complexity:
  avg_complexity: 2
  avg_uncertainty: 1
  max_dependencies: 2
  testing_scope: 2
executor: sonnet
owned_paths:
  - integrations/specsmd/githooks/**
  - integrations/specsmd/src/hook/git-hook*.ts
  - integrations/specsmd/src/bin/aidlc-hook.ts
  - integrations/specsmd/src/git/commands/hooks*.ts
  - integrations/specsmd/src/bin/aidlc-git.ts
---

# Bolt: git-guards-repo-hooks-87d7fac1

## Overview

Tracked `commit-msg`, `pre-commit`, `pre-push` hooks through `aidlc-hook git-hook` and explicit `aidlc-git hooks install|uninstall|status`.

## Objective

Deliver the stories below as specified in `memory-bank/intents/git-workflow-87d7fac1/requirements.md`; touch only the owned paths
listed in the frontmatter. Executor profile: `sonnet`. The `git:` block is written by `aidlc-git bolt start` once
that command exists; until then the work branch follows `CLAUDE.md` section 3 and FR-4.

## Stories Included

- **repository-git-hooks**: tracked `commit-msg`, `pre-commit` and `pre-push` hooks (Must, FR-17)
- **install-git-hooks**: `aidlc-git hooks install|uninstall|status` (Must, FR-17)

## Expected Outputs

- `integrations/specsmd/githooks/**`
- `integrations/specsmd/src/hook/git-hook*.ts`
- `integrations/specsmd/src/bin/aidlc-hook.ts`
- `integrations/specsmd/src/git/commands/hooks*.ts`
- `integrations/specsmd/src/bin/aidlc-git.ts`

## Dependencies

### Bolt Dependencies (within intent)

- **git-guards-bash-rules-87d7fac1** (Required): Planned
- **git-cli-delivery-87d7fac1** (Required): Planned

### Unit Dependencies (cross-unit)

- None

### Enables

- git-workflow-docs-guides-87d7fac1
