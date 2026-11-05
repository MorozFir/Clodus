---
id: human-interface-stop-hook-session-identity-93c27685
unit: human-interface
intent: parallelisation-followups-93c27685
type: tdd-verified-construction-bolt
status: planned
stories:
  - stop-hook-session-identity
created: 2026-11-05T14:00:00.000Z
current_stage: null
stages_completed: []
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
---

# Bolt: human-interface-stop-hook-session-identity-93c27685

## Overview

The stop hook decides by the session identity, not by the cwd root.

## Objective

Close f-00e50c4bdeaa, f-8d5551e77831, f-3c1e3410e83b, f-940c15822eea, f-98373506714c with repro tests in the layout aidlc-git writes.

## Stories Included

- **stop-hook-session-identity**: coordinator stop is allowed by session identity. (Must)

## Bolt Type

**Type**: tdd-verified-construction-bolt

## Expected Outputs

- repro tests that fail before the change
- the fix
- implementation notes naming the finding

## Dependencies

### Bolt Dependencies
- none
