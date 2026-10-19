---
id: git-model-integration-44ef99e2
unit: git-model
intent: parallelisation-44ef99e2
type: tdd-verified-construction-bolt
status: planned
stories:
  - single-merge-integration
  - integration-state-from-git
  - upstream-sync-policy
  - integration-conflict-on-topic
created: 2026-10-19T18:30:00Z
started: null
completed: null
current_stage: null
stages_completed: []
requires_bolts:
  - git-model-branches-44ef99e2
enables_bolts:
  - git-model-migration-44ef99e2
requires_units: []
blocks: false
complexity:
  avg_complexity: 3
  avg_uncertainty: 2
  max_dependencies: 2
  testing_scope: 2
owned_paths:
  - integrations/specsmd/src/git/commands/integrate*.ts
  - integrations/specsmd/src/git/commands/status*.ts
  - integrations/specsmd/src/git/commands/finish*.ts
  - integrations/specsmd/src/git/commands/sync*.ts
  - integrations/specsmd/src/git/commands/pr*.ts
  - integrations/specsmd/src/git/finish/**
  - integrations/specsmd/src/git/commands/start.ts
  - integrations/specsmd/src/git/cli.ts
  - integrations/specsmd/src/git/state/**
  - integrations/specsmd/testdata/git-model-integration-44ef99e2/**
models:
  complexity:
    level: high
    source: rubric
    score: 9
    risk:
      - public-interface
    rationale: score 9 (3+2+2+2), risk public-interface -> medium+1
    override_reason: null
  pin: null
---

# Bolt: git-model-integration-44ef99e2

## Objective

One `--no-ff` merge commit with `Bolt:` trailer per integration, no record commit, integration state from git, no branch-name parsing, `sync` policy, conflicts resolved on the topic branch.

## Stories Included

- [ ] **single-merge-integration**
- [ ] **integration-state-from-git**
- [ ] **upstream-sync-policy**
- [ ] **integration-conflict-on-topic**

## Expected Outputs

- `aidlc-git integrate` without record commit
- `aidlc-git sync`
- status, dependency check and finish from git

## Dependencies

### Requires

- git-model-branches-44ef99e2

### Enables

- git-model-migration-44ef99e2
