---
id: verification-gate-limits-93c27685
unit: verification-gate
intent: parallelisation-followups-93c27685
type: tdd-verified-construction-bolt
status: complete
stories:
  - gate-test-run-limits
  - refuter-limit-precedence
created: 2026-10-30T15:00:00.000Z
started: 2026-11-03T09:00:00.000Z
completed: "2026-11-03T03:17:10Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-11-03T09:30:00.000Z
    artifact: vc-01-plan.md
requires_bolts:
  - verification-gate-loop-fixes-93c27685
enables_bolts:
  - methodology-docs-docs-sync-93c27685
owned_paths:
  - integrations/specsmd/src/gate/**
  - integrations/specsmd/src/run/execution-config.ts
  - integrations/specsmd/testdata/verification-gate-limits-93c27685/**
requires_units: []
blocks: true
complexity:
  avg_complexity: 2
  avg_uncertainty: 1
  max_dependencies: 2
  testing_scope: 2
verification:
  stub_files:
    - integrations/specsmd/src/gate/tests/test-run-limits.ts
    - integrations/specsmd/src/gate/tests/refuter-precedence.ts
models:
  complexity:
    level: medium
    source: rubric
    score: 7
    risk: []
    rationale: score 7 (2+1+2+2) -> medium
    override_reason: null
  pin: null
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/verification-gate-limits-93c27685
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-verification-gate-limits-93c27685
  base_commit: 3fcd746086ab91623961b50180079d2c11b1244c
---

# Bolt: verification-gate-limits-93c27685

## Overview

Apply the shared test-run lock, the worker limit and the refuter limit precedence in `aidlc-gate`.

## Objective

Apply the shared test-run lock, the worker limit and the refuter limit precedence in `aidlc-gate`. Findings listed for the unit in `requirements.md` are settled by the settlement rule.

## Stories Included

- **gate-test-run-limits**: the red, green, stability and coverage runs of `aidlc-gate` to take the shared test-run lock and the worker limit (Must)
- **refuter-limit-precedence**: the gate configuration loader to apply the precedence of `execution.yaml` and the bolt-level `verification.max_parallel_refuters` (Must)

## Bolt Type

**Type**: tdd-verified-construction-bolt

## Expected Outputs

- lock-aware test runs in the gate
- config loader with precedence and warning
- repro tests that fail before the change, implementation notes with the settlement of every listed finding

## Dependencies

### Bolt Dependencies
- **verification-gate-loop-fixes-93c27685** (Required)

### Enables
- methodology-docs-docs-sync-93c27685
