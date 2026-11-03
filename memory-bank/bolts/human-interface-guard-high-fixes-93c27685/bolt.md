---
id: human-interface-guard-high-fixes-93c27685
unit: human-interface
intent: parallelisation-followups-93c27685
type: tdd-verified-construction-bolt
status: planned
stories:
  - guard-high-findings-fix
created: 2026-11-03T08:00:00.000Z
started: null
completed: null
current_stage: null
stages_completed: []
requires_bolts: []
enables_bolts: []
owned_paths:
  - integrations/specsmd/src/hook/worker-read-forms.ts
  - integrations/specsmd/src/hook/guard-high-fixes.test.ts
  - integrations/specsmd/src/run/questions/worktrees.ts
  - integrations/specsmd/src/run/questions/worktrees.test.ts
  - integrations/specsmd/src/run/questions/guard-high-fixes.test.ts
  - integrations/specsmd/testdata/human-interface-guard-high-fixes-93c27685/**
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

# Bolt: human-interface-guard-high-fixes-93c27685

## Overview

Close the two high findings left open by `human-interface-guards-93c27685`.

## Objective

Close f-b2cca47e5002 (`sed` label ended at `}` hides a write after `;`) and f-4964e6c868b2 (`resolveCoordinatorRoot` falls back to the bolt worktree) with repro tests that fail before the change.

## Stories Included

- **guard-high-findings-fix**: both high findings closed (Must)

## Bolt Type

**Type**: tdd-verified-construction-bolt

## Expected Outputs

- repro tests that fail before the change
- fixes in `worker-read-forms.ts` and `worktrees.ts`
- implementation notes naming both findings

## Dependencies

### Bolt Dependencies
- none
