---
id: process-metrics-baseline-44ef99e2
unit: process-metrics
intent: parallelisation-44ef99e2
type: tdd-verified-construction-bolt
status: complete
stories:
  - git-process-metrics
  - execution-question-metrics
  - baseline-report
created: 2026-10-19T18:30:00.000Z
started: 2026-10-19T19:10:00.000Z
completed: "2026-10-19T21:40:31Z"
current_stage: null
stages_completed: []
requires_bolts: []
enables_bolts:
  - process-metrics-report-44ef99e2
requires_units: []
blocks: false
complexity:
  avg_complexity: 2
  avg_uncertainty: 2
  max_dependencies: 2
  testing_scope: 2
owned_paths:
  - integrations/specsmd/src/metrics/**
  - integrations/specsmd/src/bin/aidlc-metrics.ts
  - integrations/specsmd/bin/aidlc-metrics
  - integrations/specsmd/package.json
  - integrations/specsmd/testdata/process-metrics-baseline-44ef99e2/**
  - memory-bank/intents/parallelisation-44ef99e2/metrics/**
models:
  complexity:
    level: medium
    source: rubric
    score: 8
    risk: []
    rationale: score 8 (2+2+2+2) -> medium
    override_reason: null
  pin: null
git:
  provider: orca
  branch: feature/parallelisation--construction--process-metrics-baseline--parallelisation-44ef99e2
  worktree: /home/morozfir/orca/workspaces/Clodus/feature-parallelisation-construction-process-metrics-baseline-parallelisation-44ef99e2
  base_commit: 45337f11eda9ad6883c08e1daa1cbf100577d792
  integrated_commit: 5cd2f4674bc090093176ddd5c2717841c929b192
verification:
  production_globs:
    - integrations/specsmd/src/**/*.ts
    - integrations/specsmd/bin/aidlc-metrics
    - integrations/specsmd/package.json
  stub_files:
    - integrations/specsmd/src/metrics/types.ts
    - integrations/specsmd/src/metrics/cli/main.ts
    - integrations/specsmd/src/metrics/intent-metrics.ts
    - integrations/specsmd/src/metrics/exec/waves.ts
    - integrations/specsmd/src/metrics/questions/events.ts
    - integrations/specsmd/src/metrics/report/baseline.ts
    - integrations/specsmd/src/bin/aidlc-metrics.ts
    - integrations/specsmd/bin/aidlc-metrics
---

# Bolt: process-metrics-baseline-44ef99e2

## Objective

`aidlc-metrics` CLI with git, execution and question metrics; baseline report of five recent intents; NFR "Process" targets proposed from it.

## Stories Included

- [ ] **git-process-metrics**
- [ ] **execution-question-metrics**
- [ ] **baseline-report**

## Expected Outputs

- `aidlc-metrics intent|range|report` with `--json`
- `memory-bank/intents/parallelisation-44ef99e2/metrics/baseline.md` and `baseline.json`

## Dependencies

### Requires

- None

### Enables

- process-metrics-report-44ef99e2
