---
id: git-skill-wiring-ordinal-cleanup-87d7fac1
unit: git-skill-wiring
intent: git-workflow-87d7fac1
type: tdd-verified-construction-bolt
status: planned
stories:
  - replace-ordinal-examples
  - reject-numeric-ids-in-scripts
  - hashed-id-rules-in-project-docs
created: 2026-10-09T11:50:00Z
started: null
completed: null
current_stage: null
stages_completed: []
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
owned_paths:
  - vendor/specsmd/patches/**
  - vendor/specsmd/UPSTREAM.yaml
  - .specsmd/aidlc/**
  - CLAUDE.md
  - integrations/specsmd/test/vendored-ids*.test.ts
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
