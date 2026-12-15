---
id: human-interface-stop-hook-session-identity-93c27685
unit: human-interface
intent: parallelisation-followups-93c27685
type: simple-construction-bolt
status: complete
stories:
  - stop-hook-session-identity
created: 2026-11-05T14:00:00.000Z
started: 2026-12-15T17:00:00.000Z
current_stage: null
stages_completed:
  - plan
  - implement
requires_bolts: []
enables_bolts: []
owned_paths:
  - integrations/specsmd/src/hook/session.ts
  - integrations/specsmd/src/hook/session.test.ts
  - integrations/specsmd/src/hook/stop-hook-coordinator.test.ts
  - integrations/specsmd/src/hook/stop-hook-session-identity.test.ts
  - integrations/specsmd/testdata/human-interface-stop-hook-session-identity-93c27685/**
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
  provider: null
  branch: fix/parallelisation-followups
  worktree: /home/morozfir/orca/workspaces/Clodus/dev
  base_commit: 5228301d42376f7bbfdfae7b5069daca1c5f0e0f
completed: "2026-12-15T16:21:35Z"
---

# Bolt: human-interface-stop-hook-session-identity-93c27685

## Overview

The stop hook decides by the session identity, not by the cwd root.

## Objective

Close f-00e50c4bdeaa, f-8d5551e77831, f-3c1e3410e83b, f-940c15822eea, f-98373506714c with repro tests in the layout aidlc-git writes.

## Stories Included

- **stop-hook-session-identity**: coordinator stop is allowed by session identity. (Must)

## Bolt Type

**Type**: simple-construction-bolt

## Expected Outputs

- repro tests that fail before the change
- the fix
- implementation notes naming the finding

## Dependencies

### Bolt Dependencies
- none
