---
id: process-metrics-questions-93c27685
unit: process-metrics
intent: parallelisation-followups-93c27685
type: tdd-verified-construction-bolt
status: complete
stories:
  - question-events-end-to-end
  - metrics-accuracy-fixes
created: 2026-10-30T15:00:00.000Z
started: 2026-11-03T04:00:00.000Z
completed: "2026-11-03T05:04:20Z"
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
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/process-metrics-questions-93c27685
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-process-metrics-questions-93c27685
  base_commit: d97dc05b96744dbbb6176a3f836c9840ce6209c2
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

## Expected Outputs

- end-to-end question report
- accuracy fixes
- repro tests that fail before the change, implementation notes with the settlement of every listed finding

## Dependencies

### Bolt Dependencies
- **human-interface-question-path-93c27685** (Required)

### Enables
- methodology-docs-docs-sync-93c27685
