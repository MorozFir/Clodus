---
id: human-interface-symlink-roots-93c27685
unit: human-interface
intent: parallelisation-followups-93c27685
type: tdd-verified-construction-bolt
status: planned
stories:
  - topic-level-symlink-in-bolt-worktree
  - decision-log-root-inside-bolt-worktree
created: 2026-11-05T12:00:00.000Z
current_stage: null
stages_completed: []
requires_bolts: []
enables_bolts: []
owned_paths:
  - integrations/specsmd/src/autonomy/trusted-root.ts
  - integrations/specsmd/src/autonomy/trusted-root.test.ts
  - integrations/specsmd/src/autonomy/symlink-roots.test.ts
  - integrations/specsmd/src/gate/loop/context.ts
  - integrations/specsmd/src/gate/loop/context.test.ts
  - integrations/specsmd/src/gate/loop/symlink-roots.test.ts
  - integrations/specsmd/testdata/human-interface-symlink-roots-93c27685/**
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
---

# Bolt: human-interface-symlink-roots-93c27685

## Overview

Refuse a trusted topic worktree that resolves inside the bolt worktree through a symlink (trusted-root) and by containment (gate decision log).

## Objective

Close f-0a9981c3d95d and f-c2713ef207d4 with repro tests that fail before the change.

## Stories Included

- **topic-level-symlink-in-bolt-worktree**: real-path check in topicLevel. (Must)
- **decision-log-root-inside-bolt-worktree**: containment check in decisionLogRoot. (Must)

## Bolt Type

**Type**: tdd-verified-construction-bolt

## Expected Outputs

- repro tests that fail before the change
- the fix
- implementation notes naming the finding

## Dependencies

### Bolt Dependencies
- none
