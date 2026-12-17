---
id: model-delegation-aidlc-wiring
unit: model-delegation
intent: model-selection
type: simple-construction-bolt
status: complete
stories:
  - bolt-plan-complexity-step
  - construction-stage-delegation
  - verification-loop-role-models
  - session-model-recommendation
  - project-model-rules-wiring
  - init-model-discovery-step
created: 2026-10-09T12:52:00.000Z
started: 2026-10-15T21:12:00.000Z
completed: "2026-10-15T22:35:59Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-15T21:22:00.000Z
    artifact: implementation-plan.md
  - name: implement
    completed: 2026-10-15T21:59:00.000Z
    artifact: implementation-walkthrough.md
  - name: test
    completed: 2026-10-15T22:35:00.000Z
    artifact: test-walkthrough.md
requires_bolts:
  - model-delegation-executors
  - model-delegation-run-records
  - model-resolution-discovery
enables_bolts:
  - model-selection-docs-guide
requires_units: []
blocks: false
complexity:
  avg_complexity: 2
  avg_uncertainty: 2
  max_dependencies: 2
  testing_scope: 3
models:
  complexity:
    level: high
    source: rubric
    score: 9
    risk:
      - public-interface
    rationale: score 9 (2+2+2+3), risk public-interface -> high
    override_reason: null
  pin: null
work_branch: feature/model-selection--construction--model-delegation-aidlc-wiring--model-selection
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

## Bolt: model-delegation-aidlc-wiring

### Objective

Patch `model-selection` for skills, agents and bolt template; model discovery step in `project-init` and overlay skill `model-setup`; tdd-verified overlay update; project rules and hook matcher.

### Stories Included

- [ ] **bolt-plan-complexity-step**: bolt planning to compute and show the complexity level of each bolt - Priority: Must
- [ ] **construction-stage-delegation**: construction to freeze the assignment at bolt start and run each stage on its resolved executor - Priority: Must
- [ ] **verification-loop-role-models**: the tdd-verified bolt type to spawn each role with its resolved model and effort and record each run - Priority: Must
- [ ] **session-model-recommendation**: master, inception and operations agents to show the recommended model of the current interactive stage when it differs from the session - Priority: Should
- [ ] **init-model-discovery-step**: a model discovery step in `project-init`, a re-runnable `model-setup` skill and a personal discovery offer on first activation - Priority: Must
- [ ] **project-model-rules-wiring**: initial project rules for Clodus and the hook matcher wired - Priority: Must

### Expected Outputs

- `vendor/specsmd/patches/model-selection.patch` and materialized targets
- updated tdd-verified overlay
- `.claude/settings.json`
- `memory-bank/model-selection.yaml`

Owned paths: `design.md` section 1.

### Dependencies

#### Bolt Dependencies (within intent)

- **model-delegation-executors** (Required): Planned
- **model-delegation-run-records** (Required): Planned
- **model-resolution-discovery** (Required): Planned

#### Unit Dependencies (cross-unit)

- None

#### Enables (other bolts waiting on this)
- model-selection-docs-guide

### Complexity

Level `high` (score 9 (2+2+2+3), risk public-interface -> high). The `models` block follows `design.md` section 4; it is written by hand in this intent because `aidlc-models complexity` is delivered by `model-resolution-cli`.
