---
id: human-interface-stop-hook-worker-text-93c27685
unit: human-interface
intent: parallelisation-followups-93c27685
type: tdd-verified-construction-bolt
status: complete
started: 2026-11-05T15:40:00.000Z
stories:
  - stop-hook-worker-text
created: 2026-11-05T15:00:00.000Z
current_stage: null
stages_completed: []
requires_bolts: []
enables_bolts: []
owned_paths:
  - integrations/specsmd/src/hook/session.ts
  - integrations/specsmd/src/hook/session.test.ts
  - integrations/specsmd/src/hook/stop-hook-worker-text.test.ts
  - integrations/specsmd/testdata/human-interface-stop-hook-worker-text-93c27685/**
requires_units: []
blocks: true
complexity:
  avg_complexity: 2
  avg_uncertainty: 2
  max_dependencies: 1
  testing_scope: 2
verification:
  stub_files: []
models:
  complexity:
    level: high
    source: rubric
    score: 7
    risk:
      - security
    rationale: score 7 (2+2+1+2), risk security -> high
    override_reason: null
  pin: null
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/human-interface-stop-hook-worker-text-93c27685
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-human-interface-stop-hook-worker-text-93c27685
  base_commit: b534bc9d4523fd5ef2d2a0edd170a64e0dcbb41c
completed: "2026-11-05T17:47:05Z"
---

# Bolt: human-interface-stop-hook-worker-text-93c27685

## Overview

The stop hook feedback for a worker session names the step that belongs to the worker.

## Objective

A worker is not told to run a coordinator command; repro tests that fail before the change.

## Stories Included

- **stop-hook-worker-text**: worker feedback names the worker step. (Must)

## Bolt Type

**Type**: tdd-verified-construction-bolt

## Expected Outputs

- repro tests that fail before the change
- the fix
- implementation notes naming the finding

## Dependencies

### Bolt Dependencies
- none
