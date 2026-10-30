---
id: bolt-execution-effort-93c27685
unit: bolt-execution
intent: parallelisation-followups-93c27685
type: tdd-verified-construction-bolt
status: planned
review: end-of-bolt
stories:
  - effort-per-model
created: 2026-10-30T15:00:00Z
started: null
completed: null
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

Until `verification-gate-single-review-93c27685` is integrated, this bolt runs with `review: end-of-bolt`: one review round
after the green gate, CP-A, CP-B and procedural conflicts decided by recommendation, every finding settled at CP-C.

## Expected Outputs

- per-model effort resolution with note
- repro tests that fail before the change, implementation notes with the settlement of every listed finding

## Dependencies

### Bolt Dependencies
- **verification-gate-single-review-93c27685** (Required)

### Enables
- methodology-docs-docs-sync-93c27685
