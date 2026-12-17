---
id: checkpoint-reject-command-timeout-eaffd9bd
unit: checkpoint-reject
intent: gate-checkpoint-reject-eaffd9bd
type: simple-construction-bolt
status: complete
stories:
  - configurable-gate-command-timeout
created: 2026-10-09T13:37:47.000Z
started: 2026-10-09T13:37:47.000Z
completed: "2026-10-09T15:46:25Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-09T14:47:09.000Z
    artifact: implementation-plan.md
  - name: implement
    completed: 2026-10-09T14:49:56.000Z
    artifact: implementation-walkthrough.md
  - name: test
    completed: 2026-10-09T14:58:05.000Z
    artifact: test-walkthrough.md
requires_bolts: []
enables_bolts:
  - checkpoint-reject-gate-eaffd9bd
requires_units: []
blocks: false
complexity:
  avg_complexity: 1
  avg_uncertainty: 1
  max_dependencies: 1
  testing_scope: 2
executor: opus
work_branch: fix/gate-checkpoint-reject--construction--checkpoint-reject-command-timeout--gate-checkpoint-reject-eaffd9bd
owned_paths:
  - integrations/specsmd/src/gate/loop/commands-gates.ts
  - integrations/specsmd/src/gate/tests/command-timeout.ts
  - integrations/specsmd/src/gate/tests/config.ts
  - integrations/specsmd/src/gate/tests/command-timeout.test.ts
  - integrations/specsmd/src/gate/loop/command-timeout-gates.test.ts
  - memory-bank/verification.yaml
  - docs/en/verification/configuration.md
  - docs/ru/verification/configuration.md
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

# Bolt: checkpoint-reject-command-timeout-eaffd9bd

## Overview

Configurable command timeout of the red and green gates (FR-6). Type `simple-construction-bolt` instead of the unit
default: a verified bolt would run its own green gate under the fixed 120 s limit this bolt removes.

## Stories Included

- **configurable-gate-command-timeout**: the command timeout of the red and green gates configurable (Must, FR-6)

## Dependencies

- None
