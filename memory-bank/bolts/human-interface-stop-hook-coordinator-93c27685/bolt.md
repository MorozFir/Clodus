---
id: human-interface-stop-hook-coordinator-93c27685
unit: human-interface
intent: parallelisation-followups-93c27685
type: tdd-verified-construction-bolt
status: complete
started: 2026-11-05T12:30:00.000Z
stories:
  - stop-hook-coordinator-session
created: 2026-11-05T12:00:00.000Z
current_stage: null
stages_completed: []
requires_bolts: []
enables_bolts: []
owned_paths:
  - integrations/specsmd/src/hook/session.ts
  - integrations/specsmd/src/hook/session.test.ts
  - integrations/specsmd/src/hook/stop-hook-coordinator.test.ts
  - integrations/specsmd/testdata/human-interface-stop-hook-coordinator-93c27685/**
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
  branch: bolt/human-interface-stop-hook-coordinator-93c27685
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-human-interface-stop-hook-coordinator-93c27685
  base_commit: 4a462514e3b15ff47ec31448b3264e9d31ac9c6f
completed: "2026-11-05T12:49:51Z"
---

# Bolt: human-interface-stop-hook-coordinator-93c27685

## Overview

The stop hook of the main session does not block on a bolt that a worker runs in its own worktree.

## Objective

Stop blocking the coordinator session for an isolated bolt, with repro tests that fail before the change.

## Stories Included

- **stop-hook-coordinator-session**: coordinator stop is allowed for an isolated bolt. (Must)

## Bolt Type

**Type**: tdd-verified-construction-bolt

## Expected Outputs

- repro tests that fail before the change
- the fix
- implementation notes naming the finding

## Dependencies

### Bolt Dependencies
- none
