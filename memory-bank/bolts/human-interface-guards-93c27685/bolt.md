---
id: human-interface-guards-93c27685
unit: human-interface
intent: parallelisation-followups-93c27685
type: tdd-verified-construction-bolt
status: complete
stories:
  - worker-read-rule-bypasses
  - launcher-and-decision-guard
  - guard-findings-settlement
created: 2026-10-30T15:00:00.000Z
started: 2026-11-02T20:00:00.000Z
completed: "2026-11-02T22:26:15Z"
current_stage: null
stages_completed: []
requires_bolts:
  - verification-gate-single-review-93c27685
enables_bolts:
  - methodology-docs-docs-sync-93c27685
owned_paths:
  - integrations/specsmd/src/hook/**
  - integrations/specsmd/src/autonomy/**
  - integrations/specsmd/src/run/profile.ts
  - integrations/specsmd/src/run/profile.test.ts
  - integrations/specsmd/src/run/questions/worktrees.ts
  - integrations/specsmd/src/run/questions/worktrees.test.ts
  - integrations/specsmd/testdata/human-interface-guards-93c27685/**
requires_units: []
blocks: true
complexity:
  avg_complexity: 3
  avg_uncertainty: 2
  max_dependencies: 2
  testing_scope: 3
verification:
  stub_files: []
models:
  complexity:
    level: high
    source: rubric
    score: 10
    risk:
      - security
    rationale: score 10 (3+2+2+3), risk security -> high+1
    override_reason: null
  pin: null
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/human-interface-guards-93c27685
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-human-interface-guards-93c27685
  base_commit: d2e6da9df40c2a664d6c4f33ab5b587350cbd245
---

# Bolt: human-interface-guards-93c27685

## Overview

Close the worker read-only rule and decision guard bypasses and settle the guard findings with named tool-level refusals.

## Objective

Close the worker read-only rule and decision guard bypasses and settle the guard findings with named tool-level refusals. Findings listed for the unit in `requirements.md` are settled by the settlement rule.

## Stories Included

- **worker-read-rule-bypasses**: bypasses of the read-only rule closed (Must)
- **launcher-and-decision-guard**: `xargs` long options, `coproc`, `trap`, `ssh` words and launcher forms hiding `aidlc-gate` recognised (Must)
- **guard-findings-settlement**: each guard finding settled with the tool-level refusal named (Must)

## Bolt Type

**Type**: tdd-verified-construction-bolt

## Expected Outputs

- guard fixes with repro tests
- settlement records
- repro tests that fail before the change, implementation notes with the settlement of every listed finding

## Dependencies

### Bolt Dependencies
- **verification-gate-single-review-93c27685** (Required)

### Enables
- methodology-docs-docs-sync-93c27685
