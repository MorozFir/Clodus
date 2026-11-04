---
id: human-interface-sed-whitespace-93c27685
unit: human-interface
intent: parallelisation-followups-93c27685
type: tdd-verified-construction-bolt
status: complete
stories:
  - sed-label-whitespace
created: 2026-11-04T08:00:00.000Z
started: 2026-11-04T20:05:00.000Z
completed: "2026-11-04T21:07:30Z"
current_stage: null
stages_completed: []
requires_bolts: []
enables_bolts: []
owned_paths:
  - integrations/specsmd/src/hook/worker-read-forms.ts
  - integrations/specsmd/src/hook/sed-label-whitespace.test.ts
  - integrations/specsmd/src/hook/guard-high-fixes.test.ts
  - integrations/specsmd/testdata/human-interface-sed-whitespace-93c27685/**
requires_units: []
blocks: true
complexity:
  avg_complexity: 1
  avg_uncertainty: 2
  max_dependencies: 1
  testing_scope: 2
verification:
  stub_files: []
models:
  complexity:
    level: high
    source: rubric
    score: 6
    risk:
      - security
    rationale: score 6 (1+2+1+2), risk security -> high
    override_reason: null
  pin: null
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/human-interface-sed-whitespace-93c27685
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-human-interface-sed-whitespace-93c27685
  base_commit: 35dcace88c454294e7e87686f0ba537dc5565625
---

# Bolt: human-interface-sed-whitespace-93c27685

## Overview

Close the sed label whitespace class left open by `human-interface-guard-high-fixes-93c27685`.

## Objective

Close f-0ebf1edd39f9 and f-e85a0b50b3c9 (a `sed` label ended by CR, VT or FF hides a write) and f-72362571037b (named-label cases) with repro tests that fail before the change.

## Stories Included

- **sed-label-whitespace**: label end read as GNU sed reads it (Must)

## Bolt Type

**Type**: tdd-verified-construction-bolt

## Expected Outputs

- repro tests that fail before the change
- fix in `worker-read-forms.ts`
- implementation notes naming the three findings

## Dependencies

### Bolt Dependencies
- none
