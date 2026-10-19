---
id: human-interface-autonomy-44ef99e2
unit: human-interface
intent: parallelisation-44ef99e2
type: tdd-verified-construction-bolt
status: planned
stories:
  - autonomy-level-setting
  - decision-kind-rules
  - decision-record
  - worker-human-only-guard
created: 2026-10-19T18:30:00Z
started: null
completed: null
current_stage: null
stages_completed: []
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
