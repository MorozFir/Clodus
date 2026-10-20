---
id: bolt-execution-effort-44ef99e2
unit: bolt-execution
intent: parallelisation-44ef99e2
type: tdd-verified-construction-bolt
status: complete
stories:
  - effort-by-complexity
  - bolt-worker-model-default
created: 2026-10-20T18:00:00.000Z
started: "2026-10-20T18:05:00Z"
completed: "2026-10-20T23:37:54Z"
current_stage: null
stages_completed: []
requires_bolts: []
enables_bolts:
  - methodology-docs-skills-44ef99e2
requires_units: []
blocks: false
complexity:
  avg_complexity: 2
  avg_uncertainty: 1
  max_dependencies: 2
  testing_scope: 2
owned_paths:
  - integrations/specsmd/src/models/catalog/**
  - integrations/specsmd/src/models/resolve/**
  - integrations/specsmd/src/models/config/**
  - integrations/specsmd/src/schema/model-selection*.json
  - integrations/specsmd/testdata/bolt-execution-effort-44ef99e2/**
  - .specsmd/aidlc/model-catalog.yaml
  - memory-bank/model-selection.yaml
  - integrations/specsmd/src/schema/models-project.schema.json
  - integrations/specsmd/src/models/cli/doctor.ts
  - integrations/specsmd/src/models/delegate/command.test.ts
models:
  complexity:
    level: high
    source: rubric
    score: 7
    risk:
      - public-interface
    rationale: score 7 (2+1+2+2), risk public-interface -> medium+1
    override_reason: null
  pin: null
verification:
  profile: ts
  stub_files:
    - integrations/specsmd/src/models/catalog/types.ts
    - integrations/specsmd/src/models/config/types.ts
    - integrations/specsmd/src/models/resolve/types.ts
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/bolt-execution-effort-44ef99e2
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-bolt-execution-effort-44ef99e2
  base_commit: 6570a12d01662aac6715b1611a25be26fc874679
---

# Bolt: bolt-execution-effort-44ef99e2

## Objective

Effort ranked by task complexity with `medium` as the default for ordinary work, configurable per complexity, stage
and bolt; the whole-bolt worker (`construction.worker`) on sonnet with effort medium by default (FR-17).

## Stories Included

- [ ] **effort-by-complexity**
- [ ] **bolt-worker-model-default**

## Dependencies

### Requires

- None (shares `.specsmd/aidlc/model-catalog.yaml` with bolt-execution-runner-44ef99e2: merge at integration)

### Enables

- methodology-docs-skills-44ef99e2
