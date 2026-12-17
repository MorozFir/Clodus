---
id: process-metrics-report-44ef99e2
unit: process-metrics
intent: parallelisation-44ef99e2
type: simple-construction-bolt
status: complete
stories:
  - comparison-report
created: 2026-10-19T18:30:00.000Z
started: null
completed: "2026-10-29T13:52:18Z"
current_stage: null
stages_completed: []
requires_bolts:
  - bolt-execution-wiring-44ef99e2
  - process-metrics-baseline-44ef99e2
  - methodology-docs-guide-44ef99e2
enables_bolts: []
requires_units: []
blocks: false
complexity:
  avg_complexity: 1
  avg_uncertainty: 1
  max_dependencies: 2
  testing_scope: 1
owned_paths:
  - memory-bank/intents/parallelisation-44ef99e2/metrics/**
models:
  complexity:
    level: low
    source: rubric
    score: 5
    risk: []
    rationale: score 5 (1+1+2+1) -> low
    override_reason: null
  pin: null
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/process-metrics-report-44ef99e2
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-process-metrics-report-44ef99e2
  base_commit: 0a7f9966e3d7f0b8a429af4adaf5e3bd8bdce969
---

# Bolt: process-metrics-report-44ef99e2

## Objective

Measure this intent with `aidlc-metrics` and compare it with the baseline and the NFR "Process" targets.

## Stories Included

- [ ] **comparison-report**

## Expected Outputs

- `memory-bank/intents/parallelisation-44ef99e2/metrics/comparison.md`

## Dependencies

### Requires

- process-metrics-baseline-44ef99e2
- methodology-docs-guide-44ef99e2

### Enables

- None
