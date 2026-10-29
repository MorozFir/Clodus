---
id: git-skill-wiring-ordinal-cleanup-87d7fac1
unit: git-skill-wiring
intent: git-workflow-87d7fac1
type: tdd-verified-construction-bolt
status: complete
stories:
  - replace-ordinal-examples
  - reject-numeric-ids-in-scripts
  - hashed-id-rules-in-project-docs
created: 2026-10-09T11:50:00.000Z
started: 2026-10-10T14:38:30.000Z
completed: "2026-10-10T17:39:39Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-10T14:55:00.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-10-10T15:05:00.000Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-10-10T15:20:00.000Z
    artifact: vc-03-implementation-notes.md
  - name: verify
    completed: 2026-10-10T18:00:00.000Z
    artifact: review-findings.md
  - name: report
    completed: 2026-10-10T18:10:00.000Z
    artifact: vc-04-verification-report.md
requires_bolts: []
enables_bolts:
  - git-skill-wiring-skills-87d7fac1
requires_units: []
blocks: false
complexity:
  avg_complexity: 1
  avg_uncertainty: 1
  max_dependencies: 1
  testing_scope: 2
executor: sonnet
work_branch: feature/git-workflow--construction--git-skill-wiring-ordinal-cleanup--git-workflow-87d7fac1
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
  - CLAUDE.md
  - integrations/specsmd/test/vendored-ids*.test.ts
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

# Bolt: git-skill-wiring-ordinal-cleanup-87d7fac1

## Overview

Remove ordinal leftovers, reject numeric ids in scripts, describe the hashed id format in `CLAUDE.md`, `memory-bank.yaml` and the skills.

## Objective

Deliver the stories below as specified in `memory-bank/intents/git-workflow-87d7fac1/requirements.md`; touch only the owned paths
listed in the frontmatter. Executor profile: `sonnet`. The `git:` block is written by `aidlc-git bolt start` once
that command exists; until then the work branch follows `CLAUDE.md` section 3 and FR-4.

## Stories Included

- **replace-ordinal-examples**: no ordinal id example in the materialized flow (Must, FR-3)
- **reject-numeric-ids-in-scripts**: `bolt-complete.cjs` and `artifact-validator.cjs` to reject numeric ids (Must, FR-3)
- **hashed-id-rules-in-project-docs**: `CLAUDE.md` section 4, `memory-bank.yaml` naming and the id instructions of skills to describe R10 (Must, FR-3)

## Expected Outputs

- `vendor/specsmd/patches/**`
- `vendor/specsmd/UPSTREAM.yaml`
- `.specsmd/aidlc/**`
- `CLAUDE.md`
- `integrations/specsmd/test/vendored-ids*.test.ts`

## Dependencies

### Bolt Dependencies (within intent)

- None

### Unit Dependencies (cross-unit)

- None

### Enables

- git-skill-wiring-skills-87d7fac1
