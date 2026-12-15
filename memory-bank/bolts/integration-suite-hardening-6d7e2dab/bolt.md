---
id: integration-suite-hardening-6d7e2dab
unit: integration-suite
intent: harness-guards-6d7e2dab
type: tdd-verified-construction-bolt
status: complete
stories:
  - suite-error-rolls-back
  - finish-refuses-dirty-pass
  - continue-uses-topic-suite
  - fix-pass-accepts-high
  - model-runs-merge-without-conflict
created: 2026-11-06T18:57:22.000Z
started: 2026-11-06T19:05:00.000Z
completed: "2026-11-07T14:09:59Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-11-06T19:00:09.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-11-06T19:13:37.000Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-11-06T20:13:12.000Z
    artifact: vc-03-implementation-notes.md
  - name: verify
    completed: 2026-11-06T20:23:17.000Z
    artifact: review-findings.md
requires_bolts:
  - integration-suite-run-6d7e2dab
enables_bolts:
  - harness-followups-hardening-6d7e2dab
  - approval-binding-digest-6d7e2dab
  - commit-scans-secrets-6d7e2dab
  - cost-visibility-reporting-6d7e2dab
  - supply-chain-notices-6d7e2dab
  - tool-guards-mcp-policy-6d7e2dab
  - guards-docs-sync-6d7e2dab
owned_paths:
  - integrations/specsmd/src/git/commands/integrate*.ts
  - integrations/specsmd/src/git/commands/finish*.ts
  - integrations/specsmd/src/git/suite/**
  - integrations/specsmd/src/gate/loop/commands-fix-pass*.ts
  - .gitattributes
requires_units: []
blocks: true
complexity:
  avg_complexity: 2
  avg_uncertainty: 1
  max_dependencies: 2
  testing_scope: 2
verification:
  stub_files: []
  production_globs:
    - integrations/specsmd/src/**/*.ts
    - .gitattributes
models:
  complexity:
    level: high
    source: rubric
    score: 7
    risk:
      - security
    rationale: score 7 (2+1+2+2), risk security -> medium+1
    override_reason: null
  pin: null
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/integration-suite-hardening-6d7e2dab
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-integration-suite-hardening-6d7e2dab
  base_commit: fb66d35d88e31a6950ff8eed3d61c00561c80e78
---

# Bolt: integration-suite-hardening-6d7e2dab

## Overview

Close the deferred findings of `integration-suite-run-6d7e2dab` and two defects of the flow.

## Objective

Requirement FR-19 in `memory-bank/intents/harness-guards-6d7e2dab/requirements.md`. Every later bolt of the intent waits for this bolt.

## Stories Included

- **suite-error-rolls-back**: an error in the suite step handled like a failed suite (Must)
- **finish-refuses-dirty-pass**: no pass recorded from a dirty worktree (Must)
- **continue-uses-topic-suite**: `--continue` using the suite of the topic branch (Must)
- **fix-pass-accepts-high**: any confirmed high or critical finding eligible for the fix pass (Must)
- **model-runs-merge-without-conflict**: run records merged without a conflict (Should)

## Expected Outputs

- Code and tests under `owned_paths`.

## Dependencies

- integration-suite-run-6d7e2dab
