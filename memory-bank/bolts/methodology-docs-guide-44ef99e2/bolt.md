---
id: methodology-docs-guide-44ef99e2
unit: methodology-docs
intent: parallelisation-44ef99e2
type: simple-construction-bolt
status: planned
stories:
  - parallel-execution-guide
  - git-model-guide
  - memory-practice-pointers
created: 2026-10-19T18:30:00Z
started: null
completed: null
current_stage: null
stages_completed: []
requires_bolts:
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
  - README.md
  - README.ru.md
models:
  complexity:
    level: low
    source: rubric
    score: 4
    risk: []
    rationale: score 4 (1+1+1+1) -> low
    override_reason: null
  pin: null
---

# Bolt: methodology-docs-guide-44ef99e2

## Objective

Bilingual guides for parallel execution, human interface, autonomy levels, git model and migration; personal practice memory reduced to pointers.

## Stories Included

- [ ] **parallel-execution-guide**
- [ ] **git-model-guide**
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
