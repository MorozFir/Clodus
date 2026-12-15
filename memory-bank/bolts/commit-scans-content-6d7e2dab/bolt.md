---
id: commit-scans-content-6d7e2dab
unit: commit-scans
intent: harness-guards-6d7e2dab
type: tdd-verified-construction-bolt
status: complete
stories:
  - invisible-unicode-refused
  - personal-path-refused
created: 2026-11-06T15:43:38.000Z
started: 2026-12-10T20:39:58.000Z
completed: "2026-12-11T10:34:04Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-12-10T20:40:03.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-12-10T20:48:13.000Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-12-10T21:26:00.000Z
    artifact: vc-03-implementation-notes.md
  - name: verify
    completed: 2026-12-10T21:31:06.000Z
    artifact: review-findings.md
  - name: report
    completed: 2026-12-11T10:34:12Z
    artifact: vc-04-verification-report.md
requires_bolts:
  - harness-followups-boundary-fixes-6d7e2dab
  - harness-followups-hardening-6d7e2dab
  - commit-scans-secrets-6d7e2dab
enables_bolts:
  - guards-docs-sync-6d7e2dab
owned_paths:
  - integrations/specsmd/src/hook/git-hook*.ts
  - integrations/specsmd/src/hook/scans/**
requires_units: []
blocks: true
complexity:
  avg_complexity: 1
  avg_uncertainty: 1
  max_dependencies: 1
  testing_scope: 1
verification:
  stub_files:
    - integrations/specsmd/src/hook/scans/unicode.ts
    - integrations/specsmd/src/hook/scans/personal-paths.ts
models:
  complexity:
    level: medium
    source: rubric
    score: 4
    risk:
      - security
    rationale: score 4 (1+1+1+1), risk security -> low+1
    override_reason: null
  pin:
    model: sonnet
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/commit-scans-content-6d7e2dab
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-commit-scans-content-6d7e2dab
  base_commit: ef2a406dc9db7fa3aa80a094034cf9c381be1eed
---

# Bolt: commit-scans-content-6d7e2dab

## Overview

Refuse invisible Unicode and personal paths.

## Objective

Refuse invisible Unicode and personal paths. Requirements are in `memory-bank/intents/harness-guards-6d7e2dab/requirements.md`.

## Stories Included

- **invisible-unicode-refused**: hidden characters refused in agent files (Should)
- **personal-path-refused**: personal paths refused in public files (Should)

## Expected Outputs

- Code, tests and configuration under `owned_paths`.

## Dependencies

- commit-scans-secrets-6d7e2dab
