---
id: human-interface-topic-worktree-93c27685
unit: human-interface
intent: parallelisation-followups-93c27685
type: tdd-verified-construction-bolt
status: planned
stories:
  - topic-worktree-not-bolt-worktree
created: 2026-11-05T08:00:00.000Z
started: null
completed: null
current_stage: null
stages_completed: []
requires_bolts: []
enables_bolts: []
owned_paths:
  - integrations/specsmd/src/run/questions/worktrees.ts
  - integrations/specsmd/src/run/questions/worktrees.test.ts
  - integrations/specsmd/src/run/questions/guard-high-fixes.test.ts
  - integrations/specsmd/src/run/questions/topic-worktree.test.ts
  - integrations/specsmd/testdata/human-interface-topic-worktree-93c27685/**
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

# Bolt: human-interface-topic-worktree-93c27685

## Overview

Refuse a coordinator root inside the bolt worktree.

## Objective

Close f-45c73cae0411 with repro tests that fail before the change.

## Stories Included

- **topic-worktree-not-bolt-worktree**: Refuse a coordinator root inside the bolt worktree. (Must)

## Bolt Type

**Type**: tdd-verified-construction-bolt

## Expected Outputs

- repro tests that fail before the change
- the fix
- implementation notes naming the finding

## Dependencies

### Bolt Dependencies
- none
