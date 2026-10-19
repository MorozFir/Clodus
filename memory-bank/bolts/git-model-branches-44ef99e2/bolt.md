---
id: git-model-branches-44ef99e2
unit: git-model
intent: parallelisation-44ef99e2
type: tdd-verified-construction-bolt
status: planned
stories:
  - intent-start-on-current-branch
  - configurable-target-branch
  - remove-stage-branches
  - short-bolt-branches
  - session-bolt-on-topic
created: 2026-10-19T18:30:00Z
started: null
completed: null
current_stage: null
stages_completed: []
requires_bolts: []
enables_bolts:
  - git-model-integration-44ef99e2
  - bolt-execution-runner-44ef99e2
requires_units: []
blocks: false
complexity:
  avg_complexity: 3
  avg_uncertainty: 2
  max_dependencies: 2
  testing_scope: 2
owned_paths:
  - integrations/specsmd/src/git/commands/start.ts
  - integrations/specsmd/src/git/commands/start-context.ts
  - integrations/specsmd/src/git/commands/start*.test.ts
  - integrations/specsmd/src/git/commands/commit*.ts
  - integrations/specsmd/src/git/commands/config-init*.ts
  - integrations/specsmd/src/git/config/**
  - integrations/specsmd/src/git/rules/**
  - integrations/specsmd/src/git/state/**
  - integrations/specsmd/src/git/worktree/**
  - integrations/specsmd/src/git/cli.ts
  - integrations/specsmd/src/git/cli*.test.ts
  - integrations/specsmd/src/hook/git-rules.ts
  - integrations/specsmd/src/hook/git-rules*.test.ts
  - integrations/specsmd/src/gate/loop/commands-lifecycle.ts
  - memory-bank/git.yaml
  - integrations/specsmd/testdata/git-model-branches-44ef99e2/**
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

# Bolt: git-model-branches-44ef99e2

## Objective

`intent start` on the developer's branch, configurable target, no stage branches, `bolt/<bolt-id>` branches only for isolated bolts, session bolts on the topic branch with a working gate.

## Stories Included

- [ ] **intent-start-on-current-branch**
- [ ] **configurable-target-branch**
- [ ] **remove-stage-branches**
- [ ] **short-bolt-branches**
- [ ] **session-bolt-on-topic**

## Expected Outputs

- `aidlc-git intent start`, `bolt start --isolated`
- `git.yaml`: `target_branch`, `bolt_branches`
- branch rules and hook classifier for `bolt/<id>`

## Dependencies

### Requires

- None

### Enables

- bolt-execution-runner-44ef99e2
- git-model-integration-44ef99e2
