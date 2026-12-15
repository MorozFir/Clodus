---
id: approval-binding-digest-6d7e2dab
unit: approval-binding
intent: harness-guards-6d7e2dab
type: tdd-verified-construction-bolt
status: complete
stories:
  - checkpoint-digest
  - question-artifact-digest
created: 2026-11-06T15:43:38.000Z
started: 2026-11-07T18:31:03.000Z
completed: "2026-11-07T20:22:52Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-11-07T18:31:03.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-11-07T19:14:11.000Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-11-07T20:08:49.000Z
    artifact: vc-03-implementation-notes.md
  - name: verify
    completed: 2026-11-07T20:12:51.000Z
    artifact: review-findings.md
  - name: report
    completed: 2026-11-07T20:22:40.000Z
    artifact: vc-04-verification-report.md
requires_bolts:
  - harness-followups-boundary-fixes-6d7e2dab
  - harness-followups-hardening-6d7e2dab
  - integration-suite-discover-stability-6d7e2dab
  - integration-suite-hardening-6d7e2dab
  - worker-launch-hardening-6d7e2dab
  - worker-launch-fixes-6d7e2dab
enables_bolts:
  - harness-followups-coverage-test-extension-6d7e2dab
  - guards-docs-sync-6d7e2dab
owned_paths:
  - docs/ru/approval-binding.md
  - docs/en/approval-binding.md
  - integrations/specsmd/src/gate/loop/gate-cli.ts
  - integrations/specsmd/src/gate/loop/state.ts
  - integrations/specsmd/src/gate/loop/commands-lifecycle*.ts
  - integrations/specsmd/src/gate/loop/types.ts
  - integrations/specsmd/src/run/questions/**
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
      - public-interface
    rationale: score 7 (2+2+1+2), risk public-interface -> medium+1
    override_reason: null
  pin: null
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/approval-binding-digest-6d7e2dab
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-approval-binding-digest-6d7e2dab
  base_commit: 402e06cb3d8f709ab4c76aa005c9866ae46b7db3
---

# Bolt: approval-binding-digest-6d7e2dab

## Overview

Bind approvals to reviewed content.

## Objective

Bind approvals to reviewed content. Requirements are in `memory-bank/intents/harness-guards-6d7e2dab/requirements.md`.

## Stories Included

- **checkpoint-digest**: an approval tied to what I reviewed (Should)
- **question-artifact-digest**: a stale answer refused (Should)

## Expected Outputs

- Code, tests and configuration under `owned_paths`.

## Dependencies

- none
