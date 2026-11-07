---
id: worker-launch-hardening-6d7e2dab
unit: worker-launch
intent: harness-guards-6d7e2dab
type: tdd-verified-construction-bolt
status: complete
stories:
  - completion-rule-absolute-path
  - readiness-timeout-reported
  - resume-detects-partial-install
  - green-gate-clean-environment
  - launcher-tests-umask
created: 2026-11-06T18:39:51.000Z
started: 2026-11-06T18:40:37.000Z
completed: "2026-11-07T13:50:44Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-11-06T19:00:00.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-11-06T20:41:56.000Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-11-06T21:22:37.000Z
    artifact: vc-03-implementation-notes.md
  - name: verify
    completed: 2026-11-07T00:00:00.000Z
    artifact: review-findings.md
requires_bolts:
  - worker-launch-fixes-6d7e2dab
enables_bolts:
  - harness-followups-hardening-6d7e2dab
  - approval-binding-digest-6d7e2dab
  - commit-scans-secrets-6d7e2dab
  - cost-visibility-reporting-6d7e2dab
  - supply-chain-notices-6d7e2dab
  - tool-guards-mcp-policy-6d7e2dab
  - guards-docs-sync-6d7e2dab
owned_paths:
  - integrations/specsmd/src/run/cli.ts
  - integrations/specsmd/src/run/cli.test.ts
  - integrations/specsmd/src/run/profile*.ts
  - integrations/specsmd/src/run/launch*.ts
  - integrations/specsmd/src/run/brief*.ts
  - integrations/specsmd/src/run/start*.ts
  - integrations/specsmd/src/gate/tests/**
  - integrations/specsmd/src/models/cli/launcher.test.ts
  - integrations/specsmd/src/shared/launchers.test.ts
  - third_party/specsmd/patches/**
  - third_party/specsmd/UPSTREAM.yaml
  - .specsmd/aidlc/skills/construction/bolt-start.md
requires_units: []
blocks: true
complexity:
  avg_complexity: 2
  avg_uncertainty: 1
  max_dependencies: 2
  testing_scope: 2
verification:
  stub_files: []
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
  branch: bolt/worker-launch-hardening-6d7e2dab
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-worker-launch-hardening-6d7e2dab
  base_commit: ab43639865e7f9f46934016429517bd998d30f18
---

# Bolt: worker-launch-hardening-6d7e2dab

## Overview

Close the deferred findings of `worker-launch-fixes-6d7e2dab` and the environment defects of the worker flow.

## Objective

Requirement FR-18 in `memory-bank/intents/harness-guards-6d7e2dab/requirements.md`. Every later bolt of the intent waits for this bolt.

## Stories Included

- **completion-rule-absolute-path**: the completion script allowed only by an absolute path (Must)
- **readiness-timeout-reported**: a readiness timeout reported by real code (Must)
- **resume-detects-partial-install**: an interrupted install detected on resume (Must)
- **green-gate-clean-environment**: the green gate unaffected by my environment (Must)
- **launcher-tests-umask**: launcher tests independent of the umask (Should)

## Expected Outputs

- Code, tests and the skill patch under `owned_paths`.

## Dependencies

- worker-launch-fixes-6d7e2dab
