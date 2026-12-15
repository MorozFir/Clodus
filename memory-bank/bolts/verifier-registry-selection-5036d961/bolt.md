---
id: verifier-registry-selection-5036d961
unit: verifier-registry
intent: free-model-routing-5036d961
type: simple-construction-bolt
status: complete
stories:
  - custom-verifier-registry
  - verifier-selection
created: 2026-12-15T08:29:27.000Z
started: 2026-12-15T10:00:00.000Z
completed: "2026-12-15T10:24:20Z"
current_stage: null
stages_completed: []
requires_bolts:
  - free-routing-fallback-5036d961
enables_bolts:
  - verifier-registry-create-skill-5036d961
owned_paths:
  - integrations/specsmd/src/gate/**
  - integrations/specsmd/src/hook/**
  - integrations/specsmd/src/schema/findings.schema.json
  - integrations/specsmd/src/schema/ledger.schema.json
  - integrations/specsmd/src/schema/loop-state.schema.json
  - integrations/specsmd/src/schema/verification-config.schema.json
  - integrations/specsmd/src/models/catalog/**
  - integrations/specsmd/src/models/runs/**
  - integrations/specsmd/src/run/**
  - .specsmd/aidlc/model-catalog.yaml
  - .specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md
  - memory-bank/verification.yaml
requires_units: []
blocks: false
review: end-of-bolt
complexity:
  avg_complexity: 3
  avg_uncertainty: 2
  max_dependencies: 2
  testing_scope: 2
models:
  complexity:
    level: high
    source: rubric
    score: 9
    risk:
      - public-interface
      - security
    rationale: score 9 (3+2+2+2), risk public-interface, security -> high
    override_reason: null
  pin: null
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/verifier-registry-selection-5036d961
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-verifier-registry-selection-5036d961
  base_commit: 5e15bb0a2db5392189930a2731a51c316636e78c
---

# Bolt: verifier-registry-selection-5036d961

## Objective

Registry of verifier roles, per-bolt selection with required roles, `aidlc-gate verifier check`.
