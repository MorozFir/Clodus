---
id: integration-suite-discover-stability-6d7e2dab
unit: integration-suite
intent: harness-guards-6d7e2dab
type: tdd-verified-construction-bolt
status: complete
stories:
  - discover-reserved-ids
created: 2026-11-06T20:18:18.000Z
started: 2026-11-06T20:30:00.000Z
completed: "2026-11-07T12:29:32Z"
current_stage: null
stages_completed: []
requires_bolts: []
enables_bolts:
  - harness-followups-hardening-6d7e2dab
  - approval-binding-digest-6d7e2dab
  - commit-scans-secrets-6d7e2dab
  - cost-visibility-reporting-6d7e2dab
  - supply-chain-notices-6d7e2dab
  - tool-guards-mcp-policy-6d7e2dab
  - guards-docs-sync-6d7e2dab
owned_paths:
  - integrations/specsmd/src/models/discover/**
  - integrations/specsmd/src/models/cli/discover*.ts
requires_units: []
blocks: false
complexity:
  avg_complexity: 1
  avg_uncertainty: 2
  max_dependencies: 1
  testing_scope: 1
verification:
  stub_files: []
models:
  complexity:
    level: low
    source: rubric
    score: 5
    risk: []
    rationale: score 5 (1+2+1+1) -> low
    override_reason: null
  pin: null
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/integration-suite-discover-stability-6d7e2dab
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-integration-suite-discover-stability-6d7e2dab
  base_commit: 7d6c3b8a82c8a63e52dfd568fba0a5cc513fdad9
---

# Bolt: integration-suite-discover-stability-6d7e2dab

## Overview

Make model discovery and its property test deterministic.

## Objective

Requirement FR-20 in `memory-bank/intents/harness-guards-6d7e2dab/requirements.md`. Every later bolt of the intent waits for this bolt.

## Stories Included

- **discover-reserved-ids**: model discovery behaves the same for every candidate id (Must)

## Expected Outputs

- Code and tests under `owned_paths`.

## Dependencies

- none
