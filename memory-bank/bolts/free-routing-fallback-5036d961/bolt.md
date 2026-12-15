---
id: free-routing-fallback-5036d961
unit: free-routing
intent: free-model-routing-5036d961
type: simple-construction-bolt
status: complete
stories:
  - limit-error-fallback
  - free-usage-report
created: 2026-12-15T08:21:39.000Z
started: 2026-12-15T09:15:00.000Z
completed: "2026-12-15T09:28:01Z"
current_stage: null
stages_completed: []
requires_bolts:
  - free-routing-resolve-5036d961
enables_bolts:
  - routing-docs-guide-5036d961
  - verifier-registry-selection-5036d961
owned_paths:
  - integrations/specsmd/src/run/**
  - integrations/specsmd/src/models/runs/**
  - integrations/specsmd/src/models/report/**
  - integrations/specsmd/src/models/state/**
requires_units: []
blocks: false
review: end-of-bolt
complexity:
  avg_complexity: 3
  avg_uncertainty: 2
  max_dependencies: 3
  testing_scope: 2
models:
  complexity:
    level: high
    source: rubric
    score: 10
    risk: []
    rationale: score 10 (3+2+3+2) -> high
    override_reason: null
  pin: null
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/free-routing-fallback-5036d961
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-free-routing-fallback-5036d961
  base_commit: 3493a42179c666feb737c7cf2ed2f08a1a81eaa4
---

# Bolt: free-routing-fallback-5036d961

## Objective

Limit-error classifier, one relaunch of the bolt worker on the main client, cooldown block, fallback records and report.
