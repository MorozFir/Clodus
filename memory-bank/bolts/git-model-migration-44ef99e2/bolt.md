---
id: git-model-migration-44ef99e2
unit: git-model
intent: parallelisation-44ef99e2
type: tdd-verified-construction-bolt
status: planned
stories:
  - git-block-migration
  - legacy-path-removal
created: 2026-10-19T18:30:00Z
started: null
completed: null
current_stage: null
stages_completed: []
requires_bolts:
  - git-model-integration-44ef99e2
enables_bolts:
  - methodology-docs-skills-44ef99e2
requires_units: []
blocks: false
complexity:
  avg_complexity: 2
  avg_uncertainty: 2
  max_dependencies: 2
  testing_scope: 2
owned_paths:
  - integrations/specsmd/src/git/migrate/**
  - integrations/specsmd/src/git/commands/migrate*.ts
  - integrations/specsmd/src/git/cli.ts
  - integrations/specsmd/src/git/commands/**
  - integrations/specsmd/src/git/state/**
  - integrations/specsmd/src/git/finish/**
  - integrations/specsmd/testdata/git-model-migration-44ef99e2/**
models:
  complexity:
    level: high
    source: rubric
    score: 8
    risk:
      - data-migration
    rationale: score 8 (2+2+2+2), risk data-migration -> medium+1
    override_reason: null
  pin: null
---

# Bolt: git-model-migration-44ef99e2

## Objective

`aidlc-git migrate [--dry-run]` for `git:` blocks of intents and bolts and legacy intents, integration of historical bolts from their merges, removal of the legacy path. The migration is run on the repository by `methodology-docs-skills`.

## Stories Included

- [ ] **git-block-migration**
- [ ] **legacy-path-removal**

## Expected Outputs

- `aidlc-git migrate`
- legacy code path removed

## Dependencies

### Requires

- git-model-integration-44ef99e2

### Enables

- methodology-docs-skills-44ef99e2
