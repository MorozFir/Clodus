---
id: opencode-client-profile-5036d961
unit: opencode-client
intent: free-model-routing-5036d961
type: simple-construction-bolt
status: complete
stories:
  - opencode-client-profile
  - discover-free-models
created: 2026-12-15T08:21:39.000Z
started: null
completed: "2026-12-15T08:44:56Z"
current_stage: null
stages_completed: []
requires_bolts: []
enables_bolts:
  - free-routing-resolve-5036d961
owned_paths:
  - .specsmd/aidlc/model-catalog.yaml
  - integrations/specsmd/src/models/catalog/**
  - integrations/specsmd/src/models/discover/**
  - integrations/specsmd/src/models/config/**
  - integrations/specsmd/src/models/delegate/**
  - integrations/specsmd/src/run/launch*.ts
  - integrations/specsmd/src/schema/models-*.schema.json
requires_units: []
blocks: false
review: end-of-bolt
complexity:
  avg_complexity: 2
  avg_uncertainty: 1
  max_dependencies: 2
  testing_scope: 2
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
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/opencode-client-profile-5036d961
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-opencode-client-profile-5036d961
  base_commit: a59d1c45162d23bde0faa88a7353147f62ac7a2c
---

# Bolt: opencode-client-profile-5036d961

## Objective

Client `opencode` in the catalogue and config, discovery of `-free` models, Orca launch without effort.
