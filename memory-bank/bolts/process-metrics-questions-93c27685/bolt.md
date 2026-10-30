---
id: process-metrics-questions-93c27685
unit: process-metrics
intent: parallelisation-followups-93c27685
type: tdd-verified-construction-bolt
status: planned
review: end-of-bolt
stories:
  - question-events-end-to-end
  - metrics-accuracy-fixes
created: 2026-10-30T15:00:00Z
started: null
completed: null
current_stage: null
stages_completed: []
requires_bolts:
  - human-interface-question-path-93c27685
enables_bolts:
  - methodology-docs-docs-sync-93c27685
owned_paths:
  - integrations/specsmd/src/metrics/**
  - integrations/specsmd/testdata/process-metrics-questions-93c27685/**
requires_units: []
blocks: true
complexity:
  avg_complexity: 2
  avg_uncertainty: 2
  max_dependencies: 2
  testing_scope: 3
verification:
  stub_files: []
models:
  complexity:
    level: medium
    source: rubric
    score: 9
    risk: []
    rationale: score 9 (2+2+2+3) -> medium
    override_reason: null
  pin: null
---

# Bolt: process-metrics-questions-93c27685

## Overview

Make question latency measurable end to end and fix the deferred accuracy defects of `aidlc-metrics`.

## Objective

Make question latency measurable end to end and fix the deferred accuracy defects of `aidlc-metrics`. Findings listed for the unit in `requirements.md` are settled by the settlement rule.

## Stories Included

- **question-events-end-to-end**: questions asked through `aidlc-run ask`/`inbox`/`answer` to appear as question latency (Should)
- **metrics-accuracy-fixes**: swallowed errors, local-time parsing, shallow clone refusal and the other deferred defects of `aidlc-metrics` fixed (Should)

## Bolt Type

**Type**: tdd-verified-construction-bolt

Until `verification-gate-single-review-93c27685` is integrated, this bolt runs with `review: end-of-bolt`: one review round
after the green gate, CP-A, CP-B and procedural conflicts decided by recommendation, every finding settled at CP-C.

## Expected Outputs

- end-to-end question report
- accuracy fixes
- repro tests that fail before the change, implementation notes with the settlement of every listed finding

## Dependencies

### Bolt Dependencies
- **human-interface-question-path-93c27685** (Required)

### Enables
- methodology-docs-docs-sync-93c27685
