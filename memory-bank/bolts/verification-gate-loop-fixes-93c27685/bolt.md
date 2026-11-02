---
id: verification-gate-loop-fixes-93c27685
unit: verification-gate
intent: parallelisation-followups-93c27685
type: tdd-verified-construction-bolt
status: complete
stories:
  - verify-loop-deadlock
  - stub-files-amend
  - coverage-failure-names-test
created: 2026-10-30T15:00:00.000Z
started: 2026-11-02T01:10:00.000Z
completed: "2026-11-02T23:09:19Z"
current_stage: null
stages_completed: []
requires_bolts:
  - verification-gate-single-review-93c27685
enables_bolts:
  - verification-gate-limits-93c27685
owned_paths:
  - integrations/specsmd/src/gate/**
  - integrations/specsmd/testdata/verification-gate-loop-fixes-93c27685/**
requires_units: []
blocks: true
complexity:
  avg_complexity: 2
  avg_uncertainty: 2
  max_dependencies: 2
  testing_scope: 2
verification:
  stub_files:
    - integrations/specsmd/src/gate/loop/advance.ts
    - integrations/specsmd/src/gate/loop/commands-stub-files.ts
    - integrations/specsmd/src/gate/tests/failing-tests.ts
models:
  complexity:
    level: high
    source: rubric
    score: 8
    risk:
      - public-interface
    rationale: score 8 (2+2+2+2), risk public-interface -> medium+1
    override_reason: null
  pin: null
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/verification-gate-loop-fixes-93c27685
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-verification-gate-loop-fixes-93c27685
  base_commit: d2e6da9df40c2a664d6c4f33ab5b587350cbd245
---

# Bolt: verification-gate-loop-fixes-93c27685

## Overview

Remove the verify-loop deadlock, add the `stub_files` amend command and name the failing test of a failed coverage step.

## Objective

Remove the verify-loop deadlock, add the `stub_files` amend command and name the failing test of a failed coverage step. Findings listed for the unit in `requirements.md` are settled by the settlement rule.

## Stories Included

- **verify-loop-deadlock**: the loop not to stop in `extending-tests` without an open finding (Must)
- **stub-files-amend**: a gate command that amends `verification.stub_files` of a running bolt before red (Should)
- **coverage-failure-names-test**: a failing coverage step to name the failing test (Should)

## Bolt Type

**Type**: tdd-verified-construction-bolt

## Expected Outputs

- repro test of the deadlock
- amend command
- coverage report naming the test
- repro tests that fail before the change, implementation notes with the settlement of every listed finding

## Dependencies

### Bolt Dependencies
- **verification-gate-single-review-93c27685** (Required)

### Enables
- verification-gate-limits-93c27685
