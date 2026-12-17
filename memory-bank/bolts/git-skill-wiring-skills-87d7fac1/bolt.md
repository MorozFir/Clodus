---
id: git-skill-wiring-skills-87d7fac1
unit: git-skill-wiring
intent: git-workflow-87d7fac1
type: tdd-verified-construction-bolt
status: complete
stories:
  - wire-inception-skills
  - wire-construction-skills
  - wire-operations-and-master-skills
  - wire-project-init-commit-rules
created: 2026-10-09T11:50:00.000Z
started: 2026-10-11T01:12:00Z
completed: "2026-10-11T02:47:17Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-11T01:18:47Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-10-11T01:29:26Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-10-11T01:49:23Z
    artifact: vc-03-implementation-notes.md
  - name: verify
    completed: 2026-10-11T02:41:00Z
    artifact: review-findings.md
  - name: report
    completed: 2026-10-11T02:47:17Z
    artifact: vc-04-verification-report.md
requires_bolts:
  - git-cli-delivery-87d7fac1
  - git-skill-wiring-ordinal-cleanup-87d7fac1
enables_bolts:
  - git-workflow-docs-guides-87d7fac1
requires_units:
  - git-cli
blocks: true
complexity:
  avg_complexity: 2
  avg_uncertainty: 2
  max_dependencies: 2
  testing_scope: 2
executor: sonnet
work_branch: feature/git-workflow--construction--git-skill-wiring-skills--git-workflow-87d7fac1
verification:
  profile: ts
  production_globs:
    - vendor/specsmd/patches/**
    - vendor/specsmd/UPSTREAM.yaml
    - .specsmd/aidlc/**
    - CLAUDE.md
  thresholds:
    changed_line_coverage: 0
owned_paths:
  - vendor/specsmd/patches/**
  - vendor/specsmd/UPSTREAM.yaml
  - .specsmd/aidlc/**
  - integrations/specsmd/test/vendored-git-wiring*.test.ts
  - CLAUDE.md
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

# Bolt: git-skill-wiring-skills-87d7fac1

## Overview

Fixed `aidlc-git` calls in inception, construction, operations and master skills and in `bolt-complete.cjs`.

## Objective

Deliver the stories below as specified in `memory-bank/intents/git-workflow-87d7fac1/requirements.md`; touch only the owned paths
listed in the frontmatter. Executor profile: `sonnet`. The `git:` block is written by `aidlc-git bolt start` once
that command exists; until then the work branch follows `CLAUDE.md` section 3 and FR-4.

## Stories Included

- **wire-inception-skills**: fixed `aidlc-git` calls in inception skills (Must, FR-18)
- **wire-construction-skills**: fixed `aidlc-git` calls in construction skills and `bolt-complete.cjs` (Must, FR-18)
- **wire-operations-and-master-skills**: fixed `aidlc-git` calls in operations and master skills (Must, FR-18)

- **wire-project-init-commit-rules**: `master/project-init` to ask for the commit rules and call `aidlc-git config init` (Must, FR-21, FR-18)

## Expected Outputs

- `vendor/specsmd/patches/**`
- `vendor/specsmd/UPSTREAM.yaml`
- `.specsmd/aidlc/**`
- `integrations/specsmd/test/vendored-git-wiring*.test.ts`

## Dependencies

### Bolt Dependencies (within intent)

- **git-cli-delivery-87d7fac1** (Required): Planned
- **git-skill-wiring-ordinal-cleanup-87d7fac1** (Required): Planned

### Unit Dependencies (cross-unit)

- **git-cli**: required

### Enables

- git-workflow-docs-guides-87d7fac1
