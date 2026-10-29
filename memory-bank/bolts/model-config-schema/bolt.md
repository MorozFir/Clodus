---
id: model-config-schema
unit: model-config
intent: model-selection
type: tdd-verified-construction-bolt
status: complete
stories:
  - tier-effort-scales
  - client-profiles
  - project-rules-file
  - personal-settings-file
  - local-settings-commit-guard
created: 2026-10-09T12:52:00.000Z
started: 2026-10-09T12:59:47.000Z
completed: "2026-10-14T15:46:22Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-09T13:04:09.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-10-09T13:34:04.000Z
    artifact: vc-02-test-plan.md
  - name: report
    completed: "2026-10-14T15:46:22Z"
    artifact: completion-stage-report.md
requires_bolts: []
enables_bolts:
  - model-config-catalog
  - model-resolution-core
requires_units: []
blocks: false
complexity:
  avg_complexity: 2
  avg_uncertainty: 1
  max_dependencies: 1
  testing_scope: 2
models:
  complexity:
    level: medium
    source: rubric
    score: 6
    risk:
      - security
    rationale: score 6 (2+1+1+2), risk security -> medium
    override_reason: null
  pin: null
verification:
  stub_files:
    - integrations/specsmd/src/models/config/scales.ts
    - integrations/specsmd/src/models/config/profiles.ts
    - integrations/specsmd/src/models/config/project.ts
    - integrations/specsmd/src/models/config/personal.ts
    - integrations/specsmd/src/models/config/errors.ts
    - integrations/specsmd/src/models/config/types.ts
    - integrations/specsmd/src/hook/local-settings-rule.ts
work_branch: feature/model-selection--construction--model-config-schema--model-selection
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

## Bolt: model-config-schema

### Objective

Scales, client profiles, project and personal schemas and loaders, git-ignore and guard rule for the personal file.

### Stories Included

- [ ] **tier-effort-scales**: ordered tier, effort and complexity scales with comparison helpers - Priority: Must
- [ ] **client-profiles**: client profiles that map each tier to ordered candidate models and abstract effort to client effort values - Priority: Must
- [ ] **project-rules-file**: a committed `memory-bank/model-selection.yaml` (`aidlc-models/v1`) with client overrides, stage overrides, constraints, unavailable-model policy and prices - Priority: Must
- [ ] **personal-settings-file**: a git-ignored `memory-bank/model-selection.local.yaml` with my client, executor, available/unavailable models and personal overrides - Priority: Must
- [ ] **local-settings-commit-guard**: the personal settings file to stay out of git - Priority: Must

### Expected Outputs

- `src/models/config/**`
- `src/schema/models-project.schema.json`, `models-local.schema.json`
- guard rule in `src/hook/bash-rules.ts`
- `.gitignore` entry

Owned paths: `design.md` section 1.

### Dependencies

#### Bolt Dependencies (within intent)

- None

#### Unit Dependencies (cross-unit)

- None

#### Enables (other bolts waiting on this)
- model-config-catalog
- model-resolution-core

### Complexity

Level `medium` (score 6 (2+1+1+2), risk security -> medium). The `models` block follows `design.md` section 4; it is written by hand in this intent because `aidlc-models complexity` is delivered by `model-resolution-cli`.
