---
id: bolt-execution-runner-44ef99e2
unit: bolt-execution
intent: parallelisation-44ef99e2
type: tdd-verified-construction-bolt
status: complete
stories:
  - bolt-runner-contract
  - backend-selection
  - orca-binary-resolution
  - worker-permission-profile
  - stage-delegation-reconcile
created: 2026-10-19T18:30:00.000Z
started: 2026-10-20T13:24:16.000Z
completed: "2026-10-28T18:44:30Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-20T13:31:53.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-10-20T14:09:12.000Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-10-20T23:01:34.000Z
    artifact: vc-03-implementation-notes.md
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
  - integrations/specsmd/src/run/scheduler/commands.stub.ts
  - integrations/specsmd/src/run/questions/commands.stub.ts
  - integrations/specsmd/src/bin/aidlc-run.ts
  - integrations/specsmd/bin/aidlc-run
  - integrations/specsmd/package.json
  - integrations/specsmd/src/models/delegate/**
  - integrations/specsmd/src/git/worktree/orca-client.ts
  - integrations/specsmd/src/git/worktree/orca-client.test.ts
  - integrations/specsmd/src/schema/execution.schema.json
  - memory-bank/execution.yaml
  - integrations/specsmd/testdata/bolt-execution-runner-44ef99e2/**
  - integrations/specsmd/src/hook/pre-tool-use.ts
  - integrations/specsmd/src/hook/bash-rules.ts
  - integrations/specsmd/src/hook/hook-cli.ts
  - integrations/specsmd/src/hook/types.ts
  - integrations/specsmd/src/hook/path-rules.ts
  - integrations/specsmd/src/hook/worker-*.ts
  - integrations/specsmd/src/gate/loop/gate-cli.ts
  - integrations/specsmd/src/gate/loop/context.ts
  - integrations/specsmd/src/gate/loop/worker-*.ts
  - integrations/specsmd/src/autonomy/**
  - integrations/specsmd/src/models/runs/orca.ts
  - integrations/specsmd/src/models/runs/test-helpers.ts
  - integrations/specsmd/src/models/cli/main.ts
  - integrations/specsmd/src/models/catalog/coverage.ts
  - integrations/specsmd/src/models/catalog/test-helpers.ts
  - integrations/specsmd/test/models-e2e/delegation.test.ts
  - integrations/specsmd/test/model-selection-wiring.test.ts
  - integrations/specsmd/test/run-wiring.test.ts
  - .specsmd/aidlc/model-catalog.yaml
  - .specsmd/aidlc/skills/construction/bolt-start.md
  - .specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md
  - third_party/specsmd/**
  - .claude/agents/aidlc-bolt-worker.md
  - .gitignore
owned_paths_extension:
  approved_by: Egor Morozov (coordinator, CP-A 2026-10-20)
  seam_contract: src/run/scheduler/** and src/run/questions/** belong to bolt-execution-scheduler-44ef99e2 and human-interface-questions-44ef99e2 except the two commands.stub.ts files (coordinator msg_99e32b39bf82, 2026-10-20)
  reason: stories and deferred findings require hook, gate, policy, models, skill-text and agent-definition changes (vc-01-plan.md, Owned paths extension)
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
  stub_files:
    - integrations/specsmd/src/run/types.ts
    - integrations/specsmd/src/run/orca-binary.ts
    - integrations/specsmd/src/run/execution-config.ts
    - integrations/specsmd/src/run/select.ts
    - integrations/specsmd/src/run/brief.ts
    - integrations/specsmd/src/run/profile.ts
    - integrations/specsmd/src/run/launch.ts
    - integrations/specsmd/src/run/subagent.ts
    - integrations/specsmd/src/run/run-state.ts
    - integrations/specsmd/src/run/start.ts
    - integrations/specsmd/src/run/finish.ts
    - integrations/specsmd/src/run/cli.ts
    - integrations/specsmd/src/run/scheduler/commands.stub.ts
    - integrations/specsmd/src/run/questions/commands.stub.ts
    - integrations/specsmd/src/bin/aidlc-run.ts
    - integrations/specsmd/bin/aidlc-run
    - integrations/specsmd/package.json
    - integrations/specsmd/src/hook/worker-profile.ts
    - integrations/specsmd/src/gate/loop/worker-role.ts
    - integrations/specsmd/src/autonomy/trusted-root.ts
    - integrations/specsmd/src/schema/execution.schema.json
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
