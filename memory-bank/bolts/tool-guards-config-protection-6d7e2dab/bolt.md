---
id: tool-guards-config-protection-6d7e2dab
unit: tool-guards
intent: harness-guards-6d7e2dab
type: tdd-verified-construction-bolt
status: complete
stories:
  - check-config-protected
created: 2026-11-06T15:43:38.000Z
started: 2026-12-11T11:20:00.000Z
completed: "2026-12-14T19:33:40Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-12-11T11:20:00.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-12-11T11:40:00.000Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-12-11T12:20:00.000Z
    artifact: vc-03-implementation-notes.md
  - name: verify
    completed: 2026-12-11T12:50:00.000Z
    artifact: review-findings.md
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
  stub_files:
    - integrations/specsmd/src/hook/path-rules-config.ts
models:
  complexity:
    level: medium
    source: rubric
    score: 6
    risk:
      - security
    rationale: score 6 (2+1+1+2), risk security -> low+1
    override_reason: Codex Sol models are unavailable and the developer chose Claude workers
  pin:
    model: sonnet
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/tool-guards-config-protection-6d7e2dab
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-tool-guards-config-protection-6d7e2dab
  base_commit: 3b09d45ec4597e6dac63fce5151128def2a6821c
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
