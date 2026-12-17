---
id: git-cli-foundation-87d7fac1
unit: git-cli
intent: git-workflow-87d7fac1
type: tdd-verified-construction-bolt
status: complete
stories:
  - cli-entrypoint-and-exit-codes
  - git-config-schema
  - generate-hashed-ids
  - check-id-uniqueness
  - build-and-validate-branch-names
  - validate-commit-messages
created: 2026-10-09T11:50:00.000Z
started: 2026-10-09T12:00:46.000Z
completed: "2026-10-10T14:27:37Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-09T12:04:43.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-10-10T13:02:56.000Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-10-10T13:14:20.000Z
    artifact: vc-03-implementation-notes.md
  - name: verify
    completed: 2026-10-10T14:26:47.000Z
    artifact: review-findings.md
  - name: report
    completed: 2026-10-10T14:27:37Z
    artifact: vc-04-verification-report.md
requires_bolts: []
enables_bolts:
  - git-cli-worktrees-87d7fac1
  - git-guards-bash-rules-87d7fac1
requires_units: []
blocks: false
complexity:
  avg_complexity: 2
  avg_uncertainty: 1
  max_dependencies: 2
  testing_scope: 2
executor: opus
work_branch: feature/git-workflow--construction--git-cli-foundation--git-workflow-87d7fac1
owned_paths:
  - integrations/specsmd/src/git/cli/**
  - integrations/specsmd/src/git/config/**
  - integrations/specsmd/src/git/ids/**
  - integrations/specsmd/src/git/rules/**
  - integrations/specsmd/src/bin/aidlc-git.ts
  - integrations/specsmd/bin/aidlc-git
  - integrations/specsmd/src/schema/git-config.schema.json
  - integrations/specsmd/src/shared/exit-codes.ts
  - integrations/specsmd/package.json
  - memory-bank/git.yaml
  - integrations/specsmd/testdata/git-cli-foundation-87d7fac1/**
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

# Bolt: git-cli-foundation-87d7fac1

## Overview

`aidlc-git` entry point, exit codes, configuration, hashed ids, uniqueness check, branch naming and the commit message validator shared with the guards.

## Objective

Deliver the stories below as specified in `memory-bank/intents/git-workflow-87d7fac1/requirements.md`; touch only the owned paths
listed in the frontmatter. Executor profile: `opus`. The `git:` block is written by `aidlc-git bolt start` once
that command exists; until then the work branch follows `CLAUDE.md` section 3 and FR-4.

## Stories Included

- **cli-entrypoint-and-exit-codes**: an `aidlc-git` binary with subcommand dispatch, `--json`, logging and a dedicated exit-code table (Must, FR-1, FR-2, FR-19)
- **git-config-schema**: `memory-bank/git.yaml` (`aidlc-git/v1`) loaded, validated and merged with defaults (Must, FR-19)
- **generate-hashed-ids**: `aidlc-git id new` to generate intent and bolt ids per R10 (Must, FR-1)
- **check-id-uniqueness**: `aidlc-git id check` to report whether an id is free, taken or not fully checked (Must, FR-2)
- **build-and-validate-branch-names**: one function that builds branch names from ids and one pattern that validates any name (Must, FR-4)
- **validate-commit-messages**: one validator of commit messages (Must, FR-15, FR-16, FR-17)

## Expected Outputs

- `integrations/specsmd/src/git/cli/**`
- `integrations/specsmd/src/git/config/**`
- `integrations/specsmd/src/git/ids/**`
- `integrations/specsmd/src/git/rules/**`
- `integrations/specsmd/src/bin/aidlc-git.ts`
- `integrations/specsmd/bin/aidlc-git`
- `integrations/specsmd/src/schema/git-config.schema.json`
- `integrations/specsmd/src/shared/exit-codes.ts`
- `integrations/specsmd/package.json`
- `memory-bank/git.yaml`
- `integrations/specsmd/testdata/git-cli-foundation-87d7fac1/**`

## Dependencies

### Bolt Dependencies (within intent)

- None

### Unit Dependencies (cross-unit)

- None

### Enables

- git-cli-worktrees-87d7fac1
- git-guards-bash-rules-87d7fac1
