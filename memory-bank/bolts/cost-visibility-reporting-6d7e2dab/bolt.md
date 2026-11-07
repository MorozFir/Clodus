---
id: cost-visibility-reporting-6d7e2dab
unit: cost-visibility
intent: harness-guards-6d7e2dab
type: tdd-verified-construction-bolt
status: planned
stories:
  - bolt-cost-warning
  - cache-metrics-report
created: 2026-11-06T15:43:38Z
started: null
completed: null
current_stage: null
stages_completed: []
requires_bolts:
  - harness-followups-boundary-fixes-6d7e2dab
  - harness-followups-hardening-6d7e2dab
  - integration-suite-discover-stability-6d7e2dab
  - integration-suite-hardening-6d7e2dab
  - worker-launch-hardening-6d7e2dab
  - worker-launch-fixes-6d7e2dab
enables_bolts:
  - guards-docs-sync-6d7e2dab
owned_paths:
  - integrations/specsmd/src/run/cost/**
  - integrations/specsmd/src/run/status*.ts
  - integrations/specsmd/src/models/report/**
  - integrations/specsmd/src/schema/execution.schema.json
  - memory-bank/execution.yaml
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
    level: low
    source: rubric
    score: 6
    risk: []
    rationale: score 6 (2+1+1+2) -> low
    override_reason: null
  pin: null
---

# Bolt: cost-visibility-reporting-6d7e2dab

## Overview

Warn on spending and report cache use.

## Objective

Warn on spending and report cache use. Requirements are in `memory-bank/intents/harness-guards-6d7e2dab/requirements.md`.

## Stories Included

- **bolt-cost-warning**: a warning when a bolt crosses its threshold (Should)
- **cache-metrics-report**: cache hit rate in the report (Could)

## Expected Outputs

- Code, tests and configuration under `owned_paths`.

## Dependencies

- none
