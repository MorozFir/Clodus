---
id: commit-scans-secrets-6d7e2dab
unit: commit-scans
intent: harness-guards-6d7e2dab
type: tdd-verified-construction-bolt
status: complete
stories:
  - shared-secret-rules
  - staged-secret-refused
  - gitleaks-optional
created: 2026-11-06T15:43:38.000Z
started: 2026-11-07T18:17:29.000Z
completed: "2026-12-10T20:00:51Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-11-07T21:19:18.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-11-09T15:38:12.000Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-12-10T17:29:51.000Z
    artifact: vc-03-implementation-notes.md
  - name: verify
    completed: 2026-12-10T17:45:10.000Z
    artifact: review-findings.md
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
  - integrations/specsmd/src/hook/git-rules-bolt-branches.test.ts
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
  stub_files:
    - internal/research/guard/catalog.go
    - integrations/specsmd/src/hook/scans/secret-rules.ts
  profiles:
    ts:
      production_globs:
        - integrations/specsmd/src/**/*.ts
        - internal/research/guard/**/*.go
      test_globs:
        - integrations/specsmd/**/*.test.ts
        - integrations/specsmd/testdata/**
        - integrations/specsmd/**/test-helpers.*
        - integrations/specsmd/test/**
        - integrations/specsmd/vitest.config.*
        - internal/research/guard/**/*_test.go
        - internal/research/guard/testdata/**
        - internal/research/guard/secret-rules.json
        - integrations/specsmd/src/hook/scans/mixed-test-harness*.js
        - integrations/specsmd/src/hook/scans/mixed-test-helpers.js
      commands:
        list:
          - node
          - integrations/specsmd/src/hook/scans/mixed-test-harness.js
          - list
          - "--out"
          - "{out}"
        test:
          - node
          - integrations/specsmd/src/hook/scans/mixed-test-harness.js
          - test
          - "--out"
          - "{out}"
        test_selected:
          - node
          - integrations/specsmd/src/hook/scans/mixed-test-harness.js
          - selected
          - "--out"
          - "{out}"
          - "--regex"
          - "{regex}"
        coverage:
          - node
          - integrations/specsmd/src/hook/scans/mixed-test-harness.js
          - coverage
          - "--dir"
          - "{dir}"
models:
  complexity:
    level: high
    source: rubric
    score: 8
    risk:
      - security
    rationale: score 8 (2+2+2+2), risk security -> medium+1
    override_reason: Codex Sol models are unavailable and the developer chose Claude workers
  pin:
    model: sonnet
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
