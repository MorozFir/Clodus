---
id: methodology-docs-docs-sync-93c27685
unit: methodology-docs
intent: parallelisation-followups-93c27685
type: simple-construction-bolt
status: complete
stories:
  - docs-bilingual-sync
  - vendored-flow-sync
  - autonomy-check-on-activation
created: 2026-10-30T15:00:00.000Z
started: 2026-11-03T00:00:00.000Z
completed: "2026-11-03T05:15:27Z"
current_stage: null
stages_completed: []
requires_bolts:
  - verification-gate-limits-93c27685
  - bolt-execution-effort-93c27685
  - human-interface-guards-93c27685
  - human-interface-question-path-93c27685
  - git-model-merge-request-93c27685
  - process-metrics-questions-93c27685
enables_bolts: []
owned_paths:
  - docs/en/**
  - docs/ru/**
  - README.md
  - README.ru.md
  - .specsmd/**
  - third_party/specsmd/**
  - .claude/**
requires_units: []
blocks: true
complexity:
  avg_complexity: 1
  avg_uncertainty: 1
  max_dependencies: 1
  testing_scope: 1
models:
  complexity:
    level: low
    source: rubric
    score: 4
    risk: []
    rationale: score 4 (1+1+1+1) -> low
    override_reason: null
  pin: null
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/methodology-docs-docs-sync-93c27685
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-methodology-docs-docs-sync-93c27685
  base_commit: e607e39581ae6d8fdb29154224a21445d2a40888
---

# Bolt: methodology-docs-docs-sync-93c27685

## Overview

Bilingual documentation of the intent and a clean `aidlc-sync verify`.

## Objective

Bilingual documentation of the intent and a clean `aidlc-sync verify`. Findings listed for the unit in `requirements.md` are settled by the settlement rule.

## Stories Included

- **docs-bilingual-sync**: the changed behaviour of `aidlc-run`, `aidlc-gate`, `aidlc-git intent finish` and `aidlc-metrics` described in English and Russian (Must)
- **autonomy-check-on-activation**: the agents ask for the autonomy level when the intent has none (Must)
- **vendored-flow-sync**: `aidlc-sync verify` to report no drift (Must)

## Bolt Type

**Type**: simple-construction-bolt

## Expected Outputs

- docs/en and docs/ru
- no drift
- repro tests that fail before the change, implementation notes with the settlement of every listed finding

## Dependencies

### Bolt Dependencies
- **verification-gate-limits-93c27685** (Required)
- **bolt-execution-effort-93c27685** (Required)
- **human-interface-guards-93c27685** (Required)
- **human-interface-question-path-93c27685** (Required)
- **git-model-merge-request-93c27685** (Required)
- **process-metrics-questions-93c27685** (Required)

### Enables
- none
