---
id: human-interface-ansi-c-quoting-93c27685
unit: human-interface
intent: parallelisation-followups-93c27685
type: tdd-verified-construction-bolt
status: complete
stories:
  - ansi-c-quoting-in-sed-rule
created: 2026-11-05T08:00:00.000Z
started: 2026-11-05T09:00:00.000Z
completed: "2026-11-04T23:32:47Z"
current_stage: null
stages_completed: []
requires_bolts: []
enables_bolts: []
owned_paths:
  - integrations/specsmd/src/hook/shell.ts
  - integrations/specsmd/src/hook/shell.test.ts
  - integrations/specsmd/src/hook/worker-profile.ts
  - integrations/specsmd/src/hook/worker-profile.test.ts
  - integrations/specsmd/src/hook/ansi-c-quoting.test.ts
  - integrations/specsmd/testdata/human-interface-ansi-c-quoting-93c27685/**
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
  branch: bolt/human-interface-ansi-c-quoting-93c27685
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-human-interface-ansi-c-quoting-93c27685
  base_commit: 6093e2c7cc9002e40ea746f1917a3a3197ebd10e
---

# Bolt: human-interface-ansi-c-quoting-93c27685

## Overview

Close the ANSI-C quoting bypass of the sed read rule.

## Objective

Close f-413b69fdd1b9 with repro tests that fail before the change.

## Stories Included

- **ansi-c-quoting-in-sed-rule**: Close the ANSI-C quoting bypass of the sed read rule. (Must)

## Bolt Type

**Type**: tdd-verified-construction-bolt

## Expected Outputs

- repro tests that fail before the change
- the fix
- implementation notes naming the finding

## Dependencies

### Bolt Dependencies
- none
