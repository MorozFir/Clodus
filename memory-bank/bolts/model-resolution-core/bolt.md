---
id: model-resolution-core
unit: model-resolution
intent: model-selection
type: tdd-verified-construction-bolt
status: complete
stories:
  - complexity-rubric
  - layered-precedence-merge
  - constraint-clamping
  - unavailable-model-fallback
  - bolt-assignment-freeze
created: 2026-10-09T12:52:00.000Z
started: 2026-10-14T17:08:16.000Z
completed: "2026-10-14T18:32:38Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-14T17:10:09.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-10-14T17:29:06.000Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-10-14T17:48:12.000Z
    artifact: vc-03-implementation-notes.md
  - name: verify
    completed: 2026-10-14T18:32:32.000Z
    artifact: review-findings.md
requires_bolts:
  - model-config-schema
  - model-config-catalog
enables_bolts:
  - model-resolution-cli
requires_units:
  - model-config
blocks: false
complexity:
  avg_complexity: 3
  avg_uncertainty: 1
  max_dependencies: 1
  testing_scope: 2
models:
  complexity:
    level: medium
    source: rubric
    score: 7
    risk: []
    rationale: score 7 (3+1+1+2) -> medium
    override_reason: null
  pin: null
verification:
  stub_files:
    - integrations/specsmd/src/models/complexity/rubric.ts
    - integrations/specsmd/src/models/resolve/types.ts
    - integrations/specsmd/src/models/resolve/errors.ts
    - integrations/specsmd/src/models/resolve/bolt.ts
    - integrations/specsmd/src/models/resolve/merge.ts
    - integrations/specsmd/src/models/resolve/constraints.ts
    - integrations/specsmd/src/models/resolve/availability.ts
    - integrations/specsmd/src/models/resolve/resolve.ts
    - integrations/specsmd/src/models/resolve/freeze.ts
work_branch: feature/model-selection--construction--model-resolution-core--model-selection
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

## Bolt: model-resolution-core

### Objective

Rubric, precedence merge with provenance, constraint clamping, availability fallback and frozen assignment.

### Stories Included

- [ ] **complexity-rubric**: a deterministic rubric that turns the upstream complexity block and risk flags into `low|medium|high` - Priority: Must
- [ ] **layered-precedence-merge**: tier, effort and model merged from catalogue, project, bolt pin and personal layers with per-field provenance - Priority: Must
- [ ] **constraint-clamping**: project constraints applied after the merge so that personal settings cannot bypass them - Priority: Must
- [ ] **unavailable-model-fallback**: a valid model from another tier, or an explicit refusal, when none of my tier's candidates is available - Priority: Must
- [ ] **bolt-assignment-freeze**: the assignment of every stage of a bolt frozen at bolt start - Priority: Must

### Expected Outputs

- `src/models/complexity/**`
- `src/models/resolve/**`

Owned paths: `design.md` section 1.

### Dependencies

#### Bolt Dependencies (within intent)

- **model-config-schema** (Required): Planned
- **model-config-catalog** (Required): Planned

#### Unit Dependencies (cross-unit)

- **model-config**: Planned

#### Enables (other bolts waiting on this)
- model-resolution-cli

### Complexity

Level `medium` (score 7 (3+1+1+2) -> medium). The `models` block follows `design.md` section 4; it is written by hand in this intent because `aidlc-models complexity` is delivered by `model-resolution-cli`.
