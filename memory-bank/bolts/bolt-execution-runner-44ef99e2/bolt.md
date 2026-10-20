---
id: bolt-execution-runner-44ef99e2
unit: bolt-execution
intent: parallelisation-44ef99e2
type: tdd-verified-construction-bolt
status: in-progress
stories:
  - bolt-runner-contract
  - backend-selection
  - orca-binary-resolution
  - worker-permission-profile
  - stage-delegation-reconcile
created: 2026-10-19T18:30:00Z
started: 2026-10-20T13:24:16Z
completed: null
current_stage: plan
stages_completed: []
requires_bolts:
  - bolt-execution-spike-44ef99e2
  - human-interface-autonomy-44ef99e2
  - git-model-branches-44ef99e2
enables_bolts:
  - bolt-execution-scheduler-44ef99e2
  - human-interface-questions-44ef99e2
requires_units: []
blocks: false
complexity:
  avg_complexity: 3
  avg_uncertainty: 2
  max_dependencies: 3
  testing_scope: 3
owned_paths:
  - integrations/specsmd/src/run/*.ts
  - integrations/specsmd/src/run/backends/**
  - integrations/specsmd/src/run/scheduler/*.stub.ts
  - integrations/specsmd/src/run/questions/*.stub.ts
  - integrations/specsmd/src/bin/aidlc-run.ts
  - integrations/specsmd/bin/aidlc-run
  - integrations/specsmd/package.json
  - integrations/specsmd/src/models/delegate/**
  - integrations/specsmd/src/git/worktree/orca-client.ts
  - integrations/specsmd/src/schema/execution.schema.json
  - memory-bank/execution.yaml
  - integrations/specsmd/testdata/bolt-execution-runner-44ef99e2/**
models:
  complexity:
    level: high
    source: rubric
    score: 11
    risk:
      - public-interface
    rationale: score 11 (3+2+3+3), risk public-interface -> high+1
    override_reason: null
  pin: null
verification:
  loop:
    max_rounds: 4
    max_extra_rounds: 1
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/bolt-execution-runner-44ef99e2
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-bolt-execution-runner-44ef99e2
  base_commit: 2dd0761f178796eda4aa5f9e7c3c29c32f077b2f
---

# Bolt: bolt-execution-runner-44ef99e2

## Objective

`aidlc-run` command tree, runner contract with `orca`, `subagent` and `session` backends, backend selection with recorded rule, Orca binary resolution, worker permission profiles, stage delegation reconciled with the runner.

## Stories Included

- [ ] **bolt-runner-contract**
- [ ] **backend-selection**
- [ ] **orca-binary-resolution**
- [ ] **worker-permission-profile**
- [ ] **stage-delegation-reconcile**

## Expected Outputs

- `aidlc-run start <bolt>` with launch argv or spawn spec
- `memory-bank/execution.yaml`
- stubs for scheduler and question commands; `autonomy get|set` and `decide-allowed` wired to the autonomy module

## Dependencies

### Requires

- bolt-execution-spike-44ef99e2
- human-interface-autonomy-44ef99e2 (the runner wires `aidlc-run autonomy get|set` and `decide-allowed` to the autonomy module)
- git-model-branches-44ef99e2 (shared `src/git/worktree/orca-client.ts` for binary resolution)

### Enables

- bolt-execution-scheduler-44ef99e2
- human-interface-questions-44ef99e2
