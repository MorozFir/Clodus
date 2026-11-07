---
id: commit-scans-secrets-6d7e2dab
unit: commit-scans
intent: harness-guards-6d7e2dab
type: tdd-verified-construction-bolt
status: in-progress
stories:
  - shared-secret-rules
  - staged-secret-refused
  - gitleaks-optional
created: 2026-11-06T15:43:38Z
started: 2026-11-07T18:25:00Z
completed: null
current_stage: plan
stages_completed: []
requires_bolts:
  - harness-followups-boundary-fixes-6d7e2dab
  - harness-followups-hardening-6d7e2dab
  - integration-suite-discover-stability-6d7e2dab
  - integration-suite-hardening-6d7e2dab
  - worker-launch-hardening-6d7e2dab
  - worker-launch-fixes-6d7e2dab
enables_bolts:
  - commit-scans-content-6d7e2dab
  - guards-docs-sync-6d7e2dab
owned_paths:
  - integrations/specsmd/src/hook/git-hook*.ts
  - integrations/specsmd/src/hook/scans/**
  - integrations/specsmd/githooks/**
  - internal/research/guard/**
  - memory-bank/secret-scan-allow.yaml
requires_units: []
blocks: true
complexity:
  avg_complexity: 2
  avg_uncertainty: 2
  max_dependencies: 2
  testing_scope: 2
verification:
  stub_files: []
  production_globs:
    - integrations/specsmd/src/**/*.ts
    - internal/research/guard/**/*.go
    - internal/research/guard/*.json
  test_globs:
    - integrations/specsmd/**/*.test.ts
    - integrations/specsmd/testdata/**
    - integrations/specsmd/**/test-helpers.*
    - integrations/specsmd/test/**
    - integrations/specsmd/vitest.config.*
    - internal/research/guard/**/*_test.go
    - internal/research/guard/testdata/**
models:
  complexity:
    level: high
    source: rubric
    score: 8
    risk:
      - security
    rationale: score 8 (2+2+2+2), risk security -> medium+1
    override_reason: null
  pin: null
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/commit-scans-secrets-6d7e2dab
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-commit-scans-secrets-6d7e2dab
  base_commit: 402e06cb3d8f709ab4c76aa005c9866ae46b7db3
---

# Bolt: commit-scans-secrets-6d7e2dab

## Overview

Refuse secrets in staged changes.

## Objective

Refuse secrets in staged changes. Requirements are in `memory-bank/intents/harness-guards-6d7e2dab/requirements.md`.

## Stories Included

- **shared-secret-rules**: one source of secret rules (Must)
- **staged-secret-refused**: a secret refused before the commit exists (Must)
- **gitleaks-optional**: `gitleaks` used when installed (Should)

## Expected Outputs

- Code, tests and configuration under `owned_paths`.

## Dependencies

- none
