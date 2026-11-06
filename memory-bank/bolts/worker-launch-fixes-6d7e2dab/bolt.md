---
id: worker-launch-fixes-6d7e2dab
unit: worker-launch
intent: harness-guards-6d7e2dab
type: tdd-verified-construction-bolt
status: complete
stories:
  - worker-launch-waits-ready
  - worker-reads-orca-messages
  - worker-worktree-dependencies
  - worker-profile-basics
created: 2026-11-06T17:06:29.000Z
started: 2026-11-06T17:01:00.000Z
completed: "2026-11-06T18:38:07Z"
current_stage: null
stages_completed: []
requires_bolts: []
enables_bolts:
  - approval-binding-digest-6d7e2dab
  - commit-scans-secrets-6d7e2dab
  - cost-visibility-reporting-6d7e2dab
  - supply-chain-notices-6d7e2dab
  - tool-guards-mcp-policy-6d7e2dab
  - guards-docs-sync-6d7e2dab
owned_paths:
  - integrations/specsmd/src/run/profile*.ts
  - integrations/specsmd/src/run/launch*.ts
  - integrations/specsmd/src/run/start*.ts
  - third_party/specsmd/patches/**
  - third_party/specsmd/UPSTREAM.yaml
  - .specsmd/aidlc/skills/construction/bolt-start.md
requires_units: []
blocks: false
complexity:
  avg_complexity: 2
  avg_uncertainty: 1
  max_dependencies: 2
  testing_scope: 2
verification:
  stub_files:
    - integrations/specsmd/src/run/launch-wait.ts
    - integrations/specsmd/src/run/start-install.ts
models:
  complexity:
    level: high
    source: rubric
    score: 7
    risk:
      - public-interface
      - security
    rationale: score 7 (2+1+2+2), risk public-interface, security -> high
    override_reason: null
  pin: null
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/worker-launch-fixes-6d7e2dab
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-worker-launch-fixes-6d7e2dab
  base_commit: b47fa22679ebd13a21dcce408e7b261977ab5485
---

# Bolt: worker-launch-fixes-6d7e2dab

## Overview

Make `aidlc-run start` deliver a working Orca worker.

## Objective

Added during construction: the first worker of the intent lost its task during startup, could not read Orca messages and had no dependencies. Requirement FR-17 in `memory-bank/intents/harness-guards-6d7e2dab/requirements.md`.

## Stories Included

- **worker-launch-waits-ready**: the task sent only to a ready agent (Must)
- **worker-reads-orca-messages**: `orca orchestration` allowed in the form Orca prints (Must)
- **worker-worktree-dependencies**: dependencies installed in my worktree (Must)
- **worker-profile-basics**: the plain commands the bolt type needs (Should)

## Expected Outputs

- Code, tests and the skill patch under `owned_paths`.

## Dependencies

- none
