---
id: tool-guards-mcp-policy-6d7e2dab
unit: tool-guards
intent: harness-guards-6d7e2dab
type: tdd-verified-construction-bolt
status: in-progress
stories:
  - mcp-policy-file
  - mcp-write-denied
  - mcp-guard-fails-closed
created: 2026-11-06T15:43:38Z
started: 2026-11-07T18:24:37Z
completed: null
current_stage: report
stages_completed:
  - name: plan
    completed: 2026-11-07T18:24:37Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-11-07T18:32:02Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-11-07T19:44:41.958Z
    artifact: vc-03-implementation-notes.md
  - name: verify
    completed: 2026-11-07T19:52:30Z
    artifact: review-findings.md
requires_bolts:
  - harness-followups-boundary-fixes-6d7e2dab
  - harness-followups-hardening-6d7e2dab
  - integration-suite-discover-stability-6d7e2dab
  - integration-suite-hardening-6d7e2dab
  - worker-launch-hardening-6d7e2dab
  - worker-launch-fixes-6d7e2dab
enables_bolts:
  - tool-guards-mcp-grant-6d7e2dab
  - tool-guards-config-protection-6d7e2dab
  - guards-docs-sync-6d7e2dab
owned_paths:
  - integrations/specsmd/testdata/verification-gates-hooks/contract/pre-bash-controls-no-active-bolt.json
  - integrations/specsmd/testdata/verification-gates-hooks/contract/pre-bash-no-active-bolt.json
  - integrations/specsmd/src/hook/bash-rules.test.ts
  - .codex/hooks.json
  - .codex/config.toml
  - integrations/specsmd/src/hook/bash-rules.ts
  - integrations/specsmd/bin/aidlc-hook
  - integrations/specsmd/src/hook/mcp-*.ts
  - integrations/specsmd/src/hook/pre-tool-use.ts
  - integrations/specsmd/src/hook/pre-tool-use*.test.ts
  - integrations/specsmd/src/schema/mcp-policy*
  - memory-bank/mcp-policy.yaml
  - .claude/settings.json
  - integrations/specsmd/test/e2e/harness.ts
  - integrations/specsmd/test/e2e/settings.test.ts
requires_units: []
blocks: true
complexity:
  avg_complexity: 2
  avg_uncertainty: 2
  max_dependencies: 2
  testing_scope: 2
verification:
  stub_files: []
models:
  complexity:
    level: high
    source: rubric
    score: 8
    risk:
      - public-interface
      - security
    rationale: score 8 (2+2+2+2), risk public-interface, security -> high
    override_reason: null
  pin: null
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/tool-guards-mcp-policy-6d7e2dab
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-tool-guards-mcp-policy-6d7e2dab
  base_commit: 402e06cb3d8f709ab4c76aa005c9866ae46b7db3
---

# Bolt: tool-guards-mcp-policy-6d7e2dab

## Overview

Deny every MCP call that the policy does not list.

## Objective

Deny every MCP call that the policy does not list. Requirements are in `memory-bank/intents/harness-guards-6d7e2dab/requirements.md`.

## Stories Included

- **mcp-policy-file**: a reviewed list of read-only MCP tools (Must)
- **mcp-write-denied**: an unlisted MCP tool refused in every mode (Must)
- **mcp-guard-fails-closed**: any failure of the rule to end in a deny (Must)

## Expected Outputs

- Code, tests and configuration under `owned_paths`.

## Dependencies

- none
