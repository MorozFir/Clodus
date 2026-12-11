---
id: supply-chain-audit-6d7e2dab
unit: supply-chain
intent: harness-guards-6d7e2dab
type: simple-construction-bolt
status: complete
stories:
  - dependency-audit-target
  - mcp-dependency-review-skill
  - compose-digest-pin
created: 2026-11-06T15:43:38.000Z
started: 2026-12-11T10:42:03.000Z
completed: "2026-12-11T10:43:13Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-12-11T10:43:12.000Z
    artifact: implementation-plan.md
  - name: implement
    completed: 2026-12-11T10:43:12.000Z
    artifact: implementation-walkthrough.md
  - name: test
    completed: 2026-12-11T10:43:13Z
    artifact: test-walkthrough.md
requires_bolts:
  - harness-followups-boundary-fixes-6d7e2dab
  - harness-followups-hardening-6d7e2dab
  - supply-chain-notices-6d7e2dab
  - integration-suite-run-6d7e2dab
enables_bolts:
  - guards-docs-sync-6d7e2dab
owned_paths:
  - .claude/THIRD_PARTY_NOTICES.md
  - Makefile
  - .claude/skills/aidlc-mcp-dependency-review/**
  - deploy/compose.yaml
requires_units: []
blocks: true
complexity:
  avg_complexity: 1
  avg_uncertainty: 1
  max_dependencies: 2
  testing_scope: 1
models:
  complexity:
    level: low
    source: rubric
    score: 5
    risk: []
    rationale: score 5 (1+1+2+1) -> low
    override_reason: null
  pin:
    model: sonnet
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/supply-chain-audit-6d7e2dab
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-supply-chain-audit-6d7e2dab
  base_commit: 5ade41ad700080de70cd3be882281a98cf1f9497
---

# Bolt: supply-chain-audit-6d7e2dab

## Overview

Audit dependencies and review MCP and image references.

## Objective

Audit dependencies and review MCP and image references. Requirements are in `memory-bank/intents/harness-guards-6d7e2dab/requirements.md`.

## Stories Included

- **dependency-audit-target**: one command that audits dependencies (Should)
- **mcp-dependency-review-skill**: a static review of MCP and image references (Should)
- **compose-digest-pin**: the SearXNG image pinned by digest (Should)

## Expected Outputs

- Code, tests and configuration under `owned_paths`.

## Dependencies

- supply-chain-notices-6d7e2dab
- integration-suite-run-6d7e2dab
