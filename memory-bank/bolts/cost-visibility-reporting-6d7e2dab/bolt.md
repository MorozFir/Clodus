---
id: cost-visibility-reporting-6d7e2dab
unit: cost-visibility
intent: harness-guards-6d7e2dab
type: tdd-verified-construction-bolt
status: complete
stories:
  - bolt-cost-warning
  - cache-metrics-report
created: 2026-11-06T15:43:38.000Z
started: 2026-11-07T18:25:15.000Z
completed: "2026-11-09T12:32:18Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-11-07T18:32:09.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-11-07T19:19:19.000Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-11-07T20:36:22.000Z
    artifact: vc-03-implementation-notes.md
  - name: verify
    completed: 2026-11-07T20:41:32.000Z
    artifact: review-findings.md
  - name: report
    completed: 2026-11-09T12:32:12.000Z
    artifact: vc-04-verification-report.md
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
  - integrations/specsmd/src/run/integration.ts
  - docs/ru/cost-visibility.md
  - docs/en/cost-visibility.md
  - integrations/specsmd/src/schema/model-run.schema.json
  - integrations/specsmd/src/run/cli.test.ts
  - integrations/specsmd/src/run/cli.ts
  - integrations/specsmd/src/run/execution-config.test.ts
  - integrations/specsmd/src/run/execution-config.ts
  - integrations/specsmd/src/run/finish.test.ts
  - integrations/specsmd/src/run/finish.ts
  - integrations/specsmd/src/models/runs/transcript.test.ts
  - integrations/specsmd/src/models/runs/transcript.ts
  - integrations/specsmd/src/models/runs/usage.test.ts
  - integrations/specsmd/src/models/runs/usage.ts
  - integrations/specsmd/src/models/runs/log.test.ts
  - integrations/specsmd/src/models/runs/log.ts
  - integrations/specsmd/src/models/runs/types.test.ts
  - integrations/specsmd/src/models/runs/types.ts
  - integrations/specsmd/src/models/runs/commands.test.ts
  - integrations/specsmd/src/models/runs/commands.ts
  - integrations/specsmd/src/models/runs/capture.test.ts
  - integrations/specsmd/src/models/runs/capture.ts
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
  stub_files:
    - integrations/specsmd/src/run/cost/warning.ts
    - integrations/specsmd/src/run/status.ts
models:
  complexity:
    level: low
    source: rubric
    score: 6
    risk: []
    rationale: score 6 (2+1+1+2) -> low
    override_reason: null
  pin: null
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/cost-visibility-reporting-6d7e2dab
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-cost-visibility-reporting-6d7e2dab
  base_commit: 402e06cb3d8f709ab4c76aa005c9866ae46b7db3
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
