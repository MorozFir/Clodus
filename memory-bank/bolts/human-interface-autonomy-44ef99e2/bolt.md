---
id: human-interface-autonomy-44ef99e2
unit: human-interface
intent: parallelisation-44ef99e2
type: tdd-verified-construction-bolt
status: in-progress
stories:
  - autonomy-level-setting
  - decision-kind-rules
  - decision-record
  - worker-human-only-guard
created: 2026-10-19T18:30:00Z
started: 2026-10-19T18:33:07Z
completed: null
current_stage: report
stages_completed:
  - name: plan
    completed: 2026-10-19T18:38:21Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-10-19T19:02:23Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-10-19T22:21:07Z
    artifact: vc-03-implementation-notes.md
  - name: verify
    completed: 2026-10-20T13:12:54Z
    artifact: review-findings.md
  - name: report
    completed: 2026-10-20T13:13:40Z
    artifact: vc-04-verification-report.md
requires_bolts: []
enables_bolts:
  - human-interface-questions-44ef99e2
  - methodology-docs-skills-44ef99e2
  - bolt-execution-runner-44ef99e2
requires_units: []
blocks: false
complexity:
  avg_complexity: 2
  avg_uncertainty: 2
  max_dependencies: 2
  testing_scope: 2
owned_paths:
  - integrations/specsmd/src/autonomy/**
  - integrations/specsmd/src/schema/autonomy.schema.json
  - integrations/specsmd/src/hook/bash-rules.ts
  - integrations/specsmd/src/hook/bash-rules-autonomy*.test.ts
  - memory-bank/autonomy.yaml
  - integrations/specsmd/testdata/human-interface-autonomy-44ef99e2/**
  # EN: Extension approved at CP-A (2026-10-19): gate decision records and hook environment.
  - integrations/specsmd/src/hook/types.ts
  - integrations/specsmd/src/hook/pre-tool-use.ts
  - integrations/specsmd/src/hook/hook-cli.ts
  - integrations/specsmd/src/gate/loop/gate-cli.ts
  - integrations/specsmd/src/gate/loop/commands-lifecycle.ts
  - integrations/specsmd/src/gate/loop/commands-control.ts
  - integrations/specsmd/src/gate/loop/commands-budget.ts
  - integrations/specsmd/src/gate/loop/commands-conflict.ts
  - integrations/specsmd/src/gate/loop/conflicts.ts
  - integrations/specsmd/src/gate/loop/commands-gates.ts
  - integrations/specsmd/src/gate/loop/types.ts
  - integrations/specsmd/src/gate/loop/state.ts
  - integrations/specsmd/src/gate/loop/context.ts
  - integrations/specsmd/src/gate/loop/report.ts
  - integrations/specsmd/src/gate/ledger/types.ts
  - integrations/specsmd/src/gate/ledger/ledger.ts
  - integrations/specsmd/src/gate/ledger/validate.ts
  - integrations/specsmd/src/schema/loop-state.schema.json
  - integrations/specsmd/src/schema/ledger.schema.json
  - integrations/specsmd/src/schema/gate-report.schema.json
  - integrations/specsmd/src/gate/loop/commands-decision-record*.test.ts
  - integrations/specsmd/src/gate/loop/commands-budget.test.ts
models:
  complexity:
    level: high
    source: rubric
    score: 8
    risk:
      - public-interface
      - security
    rationale: score 8 (2+2+2+2), risk public-interface, security -> high
    override_reason: null
  pin: null
verification:
  loop:
    max_rounds: 4
    max_extra_rounds: 1
  stub_files:
    - integrations/specsmd/src/autonomy/**
    - integrations/specsmd/src/hook/pre-tool-use.ts
    - integrations/specsmd/src/hook/bash-rules.ts
git:
  provider: orca
  branch: feature/parallelisation--construction--human-interface-autonomy--parallelisation-44ef99e2
  worktree: /home/morozfir/orca/workspaces/Clodus/feature-parallelisation-construction-human-interface-autonomy-parallelisation-44ef99e2
  base_commit: 45337f11eda9ad6883c08e1daa1cbf100577d792
  integrated_commit: null
---

# Bolt: human-interface-autonomy-44ef99e2

## Objective

Autonomy levels with project default and intent override, decision kinds per level, decision records with decided-by, human-only guard for Orca workers and subagents.

## Stories Included

- [ ] **autonomy-level-setting**
- [ ] **decision-kind-rules**
- [ ] **decision-record**
- [ ] **worker-human-only-guard**

## Expected Outputs

- `memory-bank/autonomy.yaml` and its schema
- autonomy module (level resolution, decision rules, decision records) exposed as functions; `bolt-execution-runner-44ef99e2` wires `aidlc-run autonomy get|set` and `decide-allowed` to it
- hook refusal for workers

## Dependencies

### Requires

- None

### Enables

- bolt-execution-runner-44ef99e2
- human-interface-questions-44ef99e2
- methodology-docs-skills-44ef99e2
