---
id: tool-guards-config-protection-6d7e2dab
unit: tool-guards
intent: harness-guards-6d7e2dab
type: tdd-verified-construction-bolt
status: planned
stories:
  - check-config-protected
created: 2026-11-06T15:43:38Z
started: null
completed: null
current_stage: null
stages_completed: []
requires_bolts:
  - harness-followups-boundary-fixes-6d7e2dab
  - harness-followups-hardening-6d7e2dab
  - tool-guards-mcp-policy-6d7e2dab
  - integration-suite-run-6d7e2dab
enables_bolts:
  - guards-docs-sync-6d7e2dab
owned_paths:
  - integrations/specsmd/src/hook/path-rules*.ts
  - integrations/specsmd/src/hook/worker-*.ts
  - integrations/specsmd/src/git/commands/integrate.ts
  - integrations/specsmd/src/git/finish/**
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
      - security
    rationale: score 6 (2+1+1+2), risk security -> low+1
    override_reason: null
  pin: null
---

# Bolt: tool-guards-config-protection-6d7e2dab

## Overview

Keep role runs from weakening checks.

## Objective

Keep role runs from weakening checks. Requirements are in `memory-bank/intents/harness-guards-6d7e2dab/requirements.md`.

## Stories Included

- **check-config-protected**: role runs unable to weaken linters (Should)

## Expected Outputs

- Code, tests and configuration under `owned_paths`.

## Dependencies

- tool-guards-mcp-policy-6d7e2dab
- integration-suite-run-6d7e2dab
