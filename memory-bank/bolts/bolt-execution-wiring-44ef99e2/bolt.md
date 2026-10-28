---
id: bolt-execution-wiring-44ef99e2
unit: bolt-execution
intent: parallelisation-44ef99e2
type: tdd-verified-construction-bolt
status: planned
stories:
  - aidlc-run-wiring
created: 2026-10-28T22:00:00Z
started: null
completed: null
current_stage: null
stages_completed: []
requires_bolts:
  - bolt-execution-runner-44ef99e2
  - bolt-execution-scheduler-44ef99e2
  - human-interface-questions-44ef99e2
enables_bolts:
  - process-metrics-report-44ef99e2
requires_units: []
blocks: false
complexity:
  avg_complexity: 2
  avg_uncertainty: 1
  max_dependencies: 2
  testing_scope: 2
owned_paths:
  - integrations/specsmd/src/run/**
  - integrations/specsmd/src/git/commands/finish*.ts
  - integrations/specsmd/src/git/finish/**
  - integrations/specsmd/testdata/bolt-execution-wiring-44ef99e2/**
models:
  complexity:
    level: medium
    source: rubric
    score: 7
    risk: []
    rationale: score 7 (2+1+2+2) -> medium
    override_reason: null
  pin: null
verification:
  stub_files:
    - integrations/specsmd/src/run/admission.ts
    - integrations/specsmd/src/run/integration.ts
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/bolt-execution-wiring-44ef99e2
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-bolt-execution-wiring-44ef99e2
  base_commit: 89740686162d188b8d2e54ef6966cebc688d0cc2
---

# Bolt: bolt-execution-wiring-44ef99e2

## Objective

Wire the integrated runner, scheduler and question routing into one `aidlc-run`: real command modules instead of
stubs, admission and run records in start, integration and event commits in finish, one execution config loader.

## Stories Included

- [ ] **aidlc-run-wiring**

## Dependencies

### Requires

- bolt-execution-runner-44ef99e2, bolt-execution-scheduler-44ef99e2, human-interface-questions-44ef99e2 (all integrated)

### Enables

- process-metrics-report-44ef99e2
