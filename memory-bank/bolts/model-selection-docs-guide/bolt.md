---
id: model-selection-docs-guide
unit: model-selection-docs
intent: model-selection
type: simple-construction-bolt
status: in-progress
stories:
  - model-selection-guide
  - model-configuration-reference
  - readme-model-selection
  - measurement-procedure
created: 2026-10-09T12:52:00Z
started: 2026-10-15T21:09:45Z
completed: null
current_stage: test
stages_completed:
  - name: plan
    completed: 2026-10-15T21:26:02Z
    artifact: implementation-plan.md
    approved_by: Egor Morozov (delegated)
  - name: implement
    completed: 2026-10-15T21:46:07Z
    artifact: implementation-walkthrough.md
    approved_by: Egor Morozov (delegated)
  - name: test
    completed: 2026-10-16T00:54:10Z
    artifact: test-walkthrough.md
    approved_by: Egor Morozov (delegated)
requires_bolts: [model-delegation-aidlc-wiring]
enables_bolts: []
requires_units: [model-delegation]
blocks: false
complexity:
  avg_complexity: 1
  avg_uncertainty: 1
  max_dependencies: 1
  testing_scope: 1
models:
  complexity:
    level: low
    source: rubric
    score: 4
    risk: []
    rationale: "score 4 (1+1+1+1) -> low"
    override_reason: null
  pin: null
work_branch: feature/model-selection--construction--model-selection-docs-guide--model-selection
---

## Bolt: model-selection-docs-guide

### Objective

Bilingual guide, configuration reference, README sections and the measurement procedure.

### Stories Included

- [ ] **model-selection-guide**: a bilingual guide to tiers, effort, layers, complexity and delegation - Priority: Must
- [ ] **model-configuration-reference**: a reference of every key of the three configuration files and the CLI - Priority: Must
- [ ] **readme-model-selection**: README.md and README.ru.md to mention model selection and link the guide - Priority: Must
- [ ] **measurement-procedure**: a documented procedure to measure cost and quality against the all-`deep` baseline on a reference bolt set - Priority: Should

### Expected Outputs

- `docs/en/model-selection/**`, `docs/ru/model-selection/**`
- `README.md`, `README.ru.md`

Owned paths: `design.md` section 1.

### Dependencies

#### Bolt Dependencies (within intent)

- **model-delegation-aidlc-wiring** (Required): Planned

#### Unit Dependencies (cross-unit)

- **model-delegation**: Planned

#### Enables (other bolts waiting on this)
- None

### Complexity

Level `low` (score 4 (1+1+1+1) -> low). The `models` block follows `design.md` section 4; it is written by hand in this intent because `aidlc-models complexity` is delivered by `model-resolution-cli`.
