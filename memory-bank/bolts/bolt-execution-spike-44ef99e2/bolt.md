---
id: bolt-execution-spike-44ef99e2
unit: bolt-execution
intent: parallelisation-44ef99e2
type: spike-bolt
status: complete
stories:
  - subagent-backend-capabilities
  - orca-backend-capabilities
  - backend-decision-rules
created: 2026-10-19T18:30:00.000Z
started: 2026-10-19T18:32:00.000Z
completed: "2026-10-19T19:15:20Z"
current_stage: null
stages_completed:
  - name: explore
    completed: 2026-10-19T19:06:06.000Z
    artifact: spike-exploration.md
  - name: document
    completed: 2026-10-19T19:13:42.000Z
    artifact: spike-report.md
requires_bolts: []
enables_bolts:
  - bolt-execution-runner-44ef99e2
  - human-interface-questions-44ef99e2
requires_units: []
blocks: false
complexity:
  avg_complexity: 1
  avg_uncertainty: 3
  max_dependencies: 3
  testing_scope: 3
owned_paths:
  - memory-bank/bolts/bolt-execution-spike-44ef99e2/**
  - memory-bank/intents/parallelisation-44ef99e2/research/**
models:
  complexity:
    level: high
    source: rubric
    score: 10
    risk: []
    rationale: score 10 (1+3+3+3) -> high
    override_reason: null
  pin: null
git:
  provider: orca
  branch: feature/parallelisation--construction--bolt-execution-spike--parallelisation-44ef99e2
  worktree: /home/morozfir/orca/workspaces/Clodus/feature-parallelisation-construction-bolt-execution-spike-parallelisation-44ef99e2
  base_commit: 45337f11eda9ad6883c08e1daa1cbf100577d792
  integrated_commit: ee922a72622c99a82541432408a234094f0358fc
---

# Bolt: bolt-execution-spike-44ef99e2

## Objective

Verify by experiment the capabilities both backends need (subagent resume, nested subagents, worktree isolation, permissions, worker detection in hooks, Orca ask/reply wake, `check --wait`, binary resolution) and produce the backend decision table.

## Stories Included

- [ ] **subagent-backend-capabilities**
- [ ] **orca-backend-capabilities**
- [ ] **backend-decision-rules**

## Expected Outputs

- `spike-exploration.md`, `spike-report.md` with evidence per question
- `memory-bank/intents/parallelisation-44ef99e2/research/backend-decision-table.md`

## Dependencies

### Requires

- None

### Enables

- bolt-execution-runner-44ef99e2
- human-interface-questions-44ef99e2

### Model Usage

<!-- aidlc-models:summary:start -->
| Stage | Executor | Tier | Model | Effort | Runs | Tokens | Cost |
| --- | --- | --- | --- | --- | --- | --- | --- |
| construction.spike.document | orca | standard | sonnet | medium | 1 | unknown | unknown |
| construction.spike.document | subagent | standard | claude-sonnet-5-5 | medium | 1 | unknown | unknown |
| construction.spike.explore | session | deep | claude-opus-5-5 | high | 1 | unknown | unknown |
<!-- aidlc-models:summary:end -->
