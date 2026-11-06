---
id: integration-suite-run-6d7e2dab
unit: integration-suite
intent: harness-guards-6d7e2dab
type: tdd-verified-construction-bolt
status: complete
stories:
  - suite-configuration
  - suite-after-integrate
  - suite-before-finish
  - suite-skip-human-only
created: 2026-11-06T15:43:38.000Z
started: 2026-11-06T16:45:00.000Z
completed: "2026-11-06T18:56:19Z"
current_stage: null
stages_completed: []
requires_bolts: []
enables_bolts:
  - tool-guards-config-protection-6d7e2dab
  - supply-chain-audit-6d7e2dab
  - guards-docs-sync-6d7e2dab
owned_paths:
  - integrations/specsmd/src/git/commands/integrate.ts
  - integrations/specsmd/src/git/commands/integrate*.test.ts
  - integrations/specsmd/src/git/commands/finish*.ts
  - integrations/specsmd/src/git/suite/**
  - integrations/specsmd/src/git/config/**
  - integrations/specsmd/src/git/test-helpers.ts
  - memory-bank/git.yaml
  - Makefile
requires_units: []
blocks: false
complexity:
  avg_complexity: 2
  avg_uncertainty: 2
  max_dependencies: 2
  testing_scope: 2
verification:
  stub_files:
    - integrations/specsmd/src/git/suite/suite.ts
    - integrations/specsmd/src/git/suite/results.ts
models:
  complexity:
    level: high
    source: rubric
    score: 8
    risk:
      - public-interface
    rationale: score 8 (2+2+2+2), risk public-interface -> medium+1
    override_reason: null
  pin: null
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/integration-suite-run-6d7e2dab
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-integration-suite-run-6d7e2dab
  base_commit: b94b689d66ec307c06a1f431d8048563ae47682f
---

# Bolt: integration-suite-run-6d7e2dab

## Overview

Run the project suite after each integration and before the MR.

## Objective

Run the project suite after each integration and before the MR. Requirements are in `memory-bank/intents/harness-guards-6d7e2dab/requirements.md`.

## Stories Included

- **suite-configuration**: the suite configured as argument arrays (Must)
- **suite-after-integrate**: the suite run on each merge (Must)
- **suite-before-finish**: `intent finish` refused without a green tip (Must)
- **suite-skip-human-only**: a recorded way to skip the suite (Must)

## Expected Outputs

- Code, tests and configuration under `owned_paths`.

## Dependencies

- none
