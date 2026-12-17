---
id: model-config-catalog
unit: model-config
intent: model-selection
type: tdd-verified-construction-bolt
status: complete
stories:
  - built-in-stage-catalogue
  - catalogue-coverage-check
created: 2026-10-09T12:52:00.000Z
started: 2026-10-14T16:00:33.000Z
completed: "2026-10-14T17:02:33Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-14T16:01:59.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-10-14T16:20:00.000Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-10-14T16:32:57.000Z
    artifact: vc-03-implementation-notes.md
  - name: verify
    completed: 2026-10-14T17:02:19.000Z
    artifact: review-findings.md
  - name: report
    completed: "2026-10-14T17:02:33Z"
    artifact: vc-04-verification-report.md
requires_bolts:
  - model-config-schema
enables_bolts:
  - model-resolution-core
requires_units: []
blocks: false
complexity:
  avg_complexity: 2
  avg_uncertainty: 2
  max_dependencies: 2
  testing_scope: 2
models:
  complexity:
    level: medium
    source: rubric
    score: 8
    risk: []
    rationale: score 8 (2+2+2+2) -> medium
    override_reason: null
  pin: null
verification:
  stub_files:
    - integrations/specsmd/src/models/catalog/types.ts
    - integrations/specsmd/src/models/catalog/catalogue.ts
    - integrations/specsmd/src/models/catalog/definition.ts
    - integrations/specsmd/src/models/catalog/coverage.ts
work_branch: feature/model-selection--construction--model-config-catalog--model-selection
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

## Bolt: model-config-catalog

### Objective

Built-in stage catalogue overlay with default table and client profiles, and the coverage test.

### Stories Included

- [ ] **built-in-stage-catalogue**: a built-in catalogue `.specsmd/aidlc/model-catalog.yaml` of AI-DLC stage keys with default tier, complexity mapping, effort and the interactive flag, plus the `claude-code` and `codex` client profiles - Priority: Must
- [ ] **catalogue-coverage-check**: a test that every stage used by AI-DLC agent definitions, skills and bolt types is in the catalogue and every catalogue key is used - Priority: Must

### Expected Outputs

- `.specsmd/aidlc/model-catalog.yaml`
- overlay entry in `vendor/specsmd/UPSTREAM.yaml`
- `src/models/catalog/**`

Owned paths: `design.md` section 1.

### Dependencies

#### Bolt Dependencies (within intent)

- **model-config-schema** (Required): Planned

#### Unit Dependencies (cross-unit)

- None

#### Enables (other bolts waiting on this)
- model-resolution-core

### Complexity

Level `medium` (score 8 (2+2+2+2) -> medium). The `models` block follows `design.md` section 4; it is written by hand in this intent because `aidlc-models complexity` is delivered by `model-resolution-cli`.
