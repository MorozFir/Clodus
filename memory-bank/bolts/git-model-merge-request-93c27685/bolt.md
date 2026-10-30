---
id: git-model-merge-request-93c27685
unit: git-model
intent: parallelisation-followups-93c27685
type: tdd-verified-construction-bolt
status: planned
review: end-of-bolt
stories:
  - merge-request-size-limit
created: 2026-10-30T15:00:00Z
started: null
completed: null
current_stage: null
stages_completed: []
requires_bolts:
  - git-model-residuals-93c27685
enables_bolts:
  - methodology-docs-docs-sync-93c27685
owned_paths:
  - integrations/specsmd/src/git/finish/publish-plan.ts
  - integrations/specsmd/src/git/finish/publish-plan.test.ts
  - integrations/specsmd/src/git/finish/pull-request-file.ts
  - integrations/specsmd/src/git/finish/pull-request-file.test.ts
  - integrations/specsmd/src/git/config/**
  - integrations/specsmd/src/schema/git-config.schema.json
  - memory-bank/git.yaml
  - integrations/specsmd/testdata/git-model-merge-request-93c27685/**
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
    level: medium
    source: rubric
    score: 6
    risk:
      - public-interface
    rationale: score 6 (2+1+1+2), risk public-interface -> low+1
    override_reason: null
  pin: null
---

# Bolt: git-model-merge-request-93c27685

## Overview

Keep the generated merge request text within the host limit.

## Objective

Keep the generated merge request text within the host limit. Findings listed for the unit in `requirements.md` are settled by the settlement rule.

## Stories Included

- **merge-request-size-limit**: `aidlc-git intent finish` to keep the merge request text within the host limit (Must)

## Bolt Type

**Type**: tdd-verified-construction-bolt

Until `verification-gate-single-review-93c27685` is integrated, this bolt runs with `review: end-of-bolt`: one review round
after the green gate, CP-A, CP-B and procedural conflicts decided by recommendation, every finding settled at CP-C.

## Expected Outputs

- condensed body
- limit key
- repro tests that fail before the change, implementation notes with the settlement of every listed finding

## Dependencies

### Bolt Dependencies
- **git-model-residuals-93c27685** (Required)

### Enables
- methodology-docs-docs-sync-93c27685
