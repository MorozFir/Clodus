---
id: methodology-docs-guide-44ef99e2
unit: methodology-docs
intent: parallelisation-44ef99e2
type: simple-construction-bolt
status: complete
stories:
  - parallel-execution-guide
  - memory-practice-pointers
created: 2026-10-19T18:30:00.000Z
started: 2026-10-28T19:20:00.000Z
completed: "2026-10-28T19:35:00Z"
current_stage: null
stages_completed: []
requires_bolts:
  - methodology-docs-git-guide-44ef99e2
  - methodology-docs-skills-44ef99e2
enables_bolts:
  - process-metrics-report-44ef99e2
requires_units: []
blocks: false
complexity:
  avg_complexity: 1
  avg_uncertainty: 1
  max_dependencies: 1
  testing_scope: 1
owned_paths:
  - docs/en/**
  - docs/ru/**
  - README.ru.md
  - README.md
models:
  complexity:
    level: low
    source: rubric
    score: 4
    risk: []
    rationale: score 4 (1+1+1+1) -> low
    override_reason: null
  pin: null
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/methodology-docs-guide-44ef99e2
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-methodology-docs-guide-44ef99e2
  base_commit: 9ffcddde2396e64ddbec9cf8ff45c4a1bd7aac15
---

# Bolt: methodology-docs-guide-44ef99e2

## Objective

Bilingual guides for parallel execution, human interface, autonomy levels, git model and migration; personal practice memory reduced to pointers.

## Stories Included

- [ ] **parallel-execution-guide**
- [ ] **memory-practice-pointers**

## Expected Outputs

- `docs/en|ru/execution/*.md`
- updated `docs/en|ru/git/workflow.md`
- memory pointers

## Dependencies

### Requires

- methodology-docs-skills-44ef99e2

### Enables

- process-metrics-report-44ef99e2
