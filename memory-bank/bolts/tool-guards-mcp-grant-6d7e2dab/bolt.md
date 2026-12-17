---
id: tool-guards-mcp-grant-6d7e2dab
unit: tool-guards
intent: harness-guards-6d7e2dab
type: simple-construction-bolt
status: complete
stories:
  - mcp-one-shot-grant
created: 2026-11-06T15:43:38.000Z
started: 2026-12-14T19:30:00.000Z
completed: "2026-12-14T19:39:28Z"
current_stage: null
stages_completed: []
requires_bolts:
  - harness-followups-boundary-fixes-6d7e2dab
  - harness-followups-hardening-6d7e2dab
  - tool-guards-mcp-policy-6d7e2dab
enables_bolts:
  - guards-docs-sync-6d7e2dab
owned_paths:
  - integrations/specsmd/src/hook/mcp-*.ts
  - integrations/specsmd/src/run/mcp/**
  - integrations/specsmd/src/hook/bash-rules.ts
  - integrations/specsmd/src/bin/aidlc-run.ts
  - integrations/specsmd/src/git/finish/**
  - integrations/specsmd/src/git/commands/integrate*.ts
  - .gitignore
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
  branch: bolt/tool-guards-mcp-grant-6d7e2dab
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-tool-guards-mcp-grant-6d7e2dab
  base_commit: 3c60ebadb6e9190562f8985c5f1087b30f44b759
---

# Bolt: tool-guards-mcp-grant-6d7e2dab

## Overview

Let a human allow one denied call.

## Objective

Let a human allow one denied call. Requirements are in `memory-bank/intents/harness-guards-6d7e2dab/requirements.md`.

## Stories Included

- **mcp-one-shot-grant**: to allow one denied call from my terminal (Must)

## Expected Outputs

- Code, tests and configuration under `owned_paths`.

## Dependencies

- tool-guards-mcp-policy-6d7e2dab

Coordinator note 2026-12-14: process simplified by the developer (simple-construction-bolt). Also fix deferred finding f-b7b176bf63c4 of tool-guards-config-protection-6d7e2dab: aidlc-git integrate returns for session bolts before the check-config refusal; run the refusal first.
