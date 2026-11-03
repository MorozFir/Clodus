---
id: bolt-execution-effort-93c27685
unit: bolt-execution
intent: parallelisation-followups-93c27685
type: tdd-verified-construction-bolt
status: complete
stories:
  - effort-per-model
created: 2026-10-30T15:00:00.000Z
started: 2026-11-02T20:00:00.000Z
completed: "2026-11-03T03:59:07Z"
current_stage: null
stages_completed: []
requires_bolts:
  - verification-gate-single-review-93c27685
enables_bolts:
  - methodology-docs-docs-sync-93c27685
owned_paths:
  - integrations/specsmd/src/models/**
  - integrations/specsmd/testdata/bolt-execution-effort-93c27685/**
requires_units: []
blocks: true
complexity:
  avg_complexity: 2
  avg_uncertainty: 1
  max_dependencies: 1
  testing_scope: 2
verification:
  stub_files: []
models:
  complexity:
    level: low
    source: rubric
    score: 6
    risk: []
    rationale: score 6 (2+1+1+2) -> low
    override_reason: null
  pin: null
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/bolt-execution-effort-93c27685
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-bolt-execution-effort-93c27685
  base_commit: d2e6da9df40c2a664d6c4f33ab5b587350cbd245
---

# Bolt: bolt-execution-effort-93c27685

## Overview

Decide effort support from the effort levels of the resolved model.

## Objective

Decide effort support from the effort levels of the resolved model. Findings listed for the unit in `requirements.md` are settled by the settlement rule.

## Stories Included

- **effort-per-model**: effort support decided from the effort levels of the resolved model (Should)

## Bolt Type

**Type**: tdd-verified-construction-bolt

## Expected Outputs

- per-model effort resolution with note
- repro tests that fail before the change, implementation notes with the settlement of every listed finding

## Dependencies

### Bolt Dependencies
- **verification-gate-single-review-93c27685** (Required)

### Enables
- methodology-docs-docs-sync-93c27685
