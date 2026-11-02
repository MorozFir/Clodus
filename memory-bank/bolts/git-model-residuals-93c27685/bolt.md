---
id: git-model-residuals-93c27685
unit: git-model
intent: parallelisation-followups-93c27685
type: tdd-verified-construction-bolt
status: complete
stories:
  - git-finish-checks-and-scans
  - git-integration-robustness
created: 2026-10-30T15:00:00.000Z
started: 2026-11-02T20:00:00.000Z
completed: "2026-11-02T22:28:13Z"
current_stage: null
stages_completed: []
requires_bolts:
  - verification-gate-single-review-93c27685
enables_bolts:
  - git-model-merge-request-93c27685
owned_paths:
  - integrations/specsmd/src/git/finish/checks.ts
  - integrations/specsmd/src/git/finish/checks*.test.ts
  - integrations/specsmd/src/git/state/**
  - integrations/specsmd/src/git/worktree/**
  - integrations/specsmd/src/git/ids/**
  - integrations/specsmd/src/git/commands/**
  - integrations/specsmd/src/git/rules/**
  - integrations/specsmd/src/git/errors.ts
  - integrations/specsmd/src/git/fetch.ts
  - integrations/specsmd/src/git/cli.ts
  - integrations/specsmd/src/git/cli*.test.ts
  - integrations/specsmd/testdata/git-model-residuals-93c27685/**
requires_units: []
blocks: true
complexity:
  avg_complexity: 2
  avg_uncertainty: 2
  max_dependencies: 2
  testing_scope: 2
verification:
  stub_files: []
models:
  complexity:
    level: medium
    source: rubric
    score: 8
    risk: []
    rationale: score 8 (2+2+2+2) -> medium
    override_reason: null
  pin: null
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/git-model-residuals-93c27685
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-git-model-residuals-93c27685
  base_commit: d2e6da9df40c2a664d6c4f33ab5b587350cbd245
---

# Bolt: git-model-residuals-93c27685

## Overview

Close the residual defects of the git model.

## Objective

Close the residual defects of the git model. Findings listed for the unit in `requirements.md` are settled by the settlement rule.

## Stories Included

- **git-finish-checks-and-scans**: finish checks and scans to see unmerged `bolt/<id>` branches and legacy bolts (Should)
- **git-integration-robustness**: integrate of isolated bolts tested and its reads bounded (Should)

## Bolt Type

**Type**: tdd-verified-construction-bolt

## Expected Outputs

- finish checks, scans
- integrate tests
- repro tests that fail before the change, implementation notes with the settlement of every listed finding

## Dependencies

### Bolt Dependencies
- **verification-gate-single-review-93c27685** (Required)

### Enables
- git-model-merge-request-93c27685
