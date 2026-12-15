---
id: free-routing-resolve-5036d961
unit: free-routing
intent: free-model-routing-5036d961
type: simple-construction-bolt
status: complete
stories:
  - routing-rule-config
  - resolve-free-routing
  - cooldown-state
created: 2026-12-15T08:21:39.000Z
started: 2026-12-15T08:55:00.000Z
completed: "2026-12-15T09:02:57Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-12-15T09:10:00.000Z
    artifact: implementation-plan.md
  - name: implement
    completed: 2026-12-15T09:40:00.000Z
    artifact: implementation-walkthrough.md
  - name: test
    completed: 2026-12-15T10:20:00.000Z
    artifact: test-walkthrough.md
requires_bolts:
  - opencode-client-profile-5036d961
enables_bolts:
  - free-routing-fallback-5036d961
owned_paths:
  - integrations/specsmd/src/models/config/**
  - integrations/specsmd/src/models/resolve/**
  - integrations/specsmd/src/models/cli/**
  - integrations/specsmd/src/models/state/**
  - integrations/specsmd/src/schema/models-*.schema.json
  - .gitignore
  - memory-bank/model-selection.yaml
requires_units: []
blocks: false
review: end-of-bolt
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
      - public-interface
    rationale: score 6 (2+1+1+2), risk public-interface -> low+1
    override_reason: null
  pin: null
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/free-routing-resolve-5036d961
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-free-routing-resolve-5036d961
  base_commit: 80a9dcd06c77131bd21f0df63aa3af22dc84b7cf
---

# Bolt: free-routing-resolve-5036d961

## Objective

`free_routing` config and validation, routing step in resolution with reasons, cooldown state file.
