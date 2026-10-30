---
id: verification-gate-single-review-93c27685
unit: verification-gate
intent: parallelisation-followups-93c27685
type: tdd-verified-construction-bolt
status: in-progress
review: end-of-bolt
stories:
  - single-review-enforcement
  - checkpoint-recommendation-record
  - review-mode-removal
  - running-bolt-snapshot
created: 2026-10-30T15:00:00Z
started: 2026-10-30T17:00:00Z
completed: null
current_stage: plan
stages_completed: []
requires_bolts: []
enables_bolts:
  - verification-gate-loop-fixes-93c27685
  - bolt-execution-finish-isolation-93c27685
  - bolt-execution-effort-93c27685
  - human-interface-guards-93c27685
  - git-model-residuals-93c27685
owned_paths:
  - integrations/specsmd/src/gate/loop/**
  - integrations/specsmd/src/autonomy/**
  - integrations/specsmd/src/run/brief.ts
  - integrations/specsmd/src/run/brief.test.ts
  - integrations/specsmd/src/schema/verification-config.schema.json
  - memory-bank/verification.yaml
  - .specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt*
  - .specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt/**
  - .specsmd/aidlc/skills/construction/**
  - .specsmd/aidlc/agents/construction-agent.md
  - .claude/agents/specsmd-construction-agent.md
  - docs/en/verification/**
  - docs/ru/verification/**
  - docs/en/execution/human-interface.md
  - docs/ru/execution/human-interface.md
  - integrations/specsmd/testdata/verification-gate-single-review-93c27685/**
  - integrations/specsmd/src/gate/tests/types.ts
  - integrations/specsmd/src/gate/tests/config.ts
  - integrations/specsmd/src/gate/tests/config.test.ts
  - integrations/specsmd/src/schema/loop-state.schema.json
  - integrations/specsmd/src/schema/event-log.schema.json
  - integrations/specsmd/src/hook/bash-rules.ts
  - integrations/specsmd/src/hook/types.ts
  - integrations/specsmd/src/hook/bash-rules-autonomy.test.ts
  - integrations/specsmd/src/run/profile.ts
  - integrations/specsmd/src/run/profile.test.ts
  - integrations/specsmd/test/e2e/**
  - third_party/specsmd/patches/coordinator-loop-skills.patch
  - third_party/specsmd/UPSTREAM.yaml
requires_units: []
blocks: false
complexity:
  avg_complexity: 3
  avg_uncertainty: 2
  max_dependencies: 3
  testing_scope: 3
verification:
  stub_files: []
  production_globs:
    - "integrations/specsmd/src/**/*.ts"
    - "integrations/specsmd/src/schema/*.json"
    - "memory-bank/verification.yaml"
    - ".specsmd/aidlc/**"
    - ".claude/agents/specsmd-construction-agent.md"
    - "third_party/specsmd/**"
    - "docs/en/**"
    - "docs/ru/**"
    - "README.md"
    - "README.ru.md"
models:
  complexity:
    level: high
    source: rubric
    score: 11
    risk:
      - public-interface
      - security
    rationale: score 11 (3+2+3+3), risk public-interface, security -> high
    override_reason: null
  pin: null
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/verification-gate-single-review-93c27685
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-verification-gate-single-review-93c27685
  base_commit: 2579bec5e537693958708917c384f7549287cc7f
---

# Bolt: verification-gate-single-review-93c27685

## Overview

Make one end-of-bolt review round the only behaviour of `aidlc-gate` and the bolt type, and remove the `review` key and the per-round mode.

## Objective

Make one end-of-bolt review round the only behaviour of `aidlc-gate` and the bolt type, and remove the `review` key and the per-round mode. Findings listed for the unit in `requirements.md` are settled by the settlement rule.

## Stories Included

- **single-review-enforcement**: `aidlc-gate` to run exactly one review round after the green gate (Must)
- **checkpoint-recommendation-record**: CP-A, CP-B, procedural conflicts and gate resumes inside the bolt to be decided by recommendation (Must)
- **review-mode-removal**: the `review` key and the per-round mode removed everywhere (Must)
- **running-bolt-snapshot**: a running bolt to keep its loop snapshot (Must)

## Bolt Type

**Type**: tdd-verified-construction-bolt

Until `verification-gate-single-review-93c27685` is integrated, this bolt runs with `review: end-of-bolt`: one review round
after the green gate, CP-A, CP-B and procedural conflicts decided by recommendation, every finding settled at CP-C.

## Expected Outputs

- gate loop enforcing one review round
- recommendation records for CP-A/CP-B
- schema and config without the old keys
- bilingual verification docs
- repro tests that fail before the change, implementation notes with the settlement of every listed finding

## Dependencies

### Bolt Dependencies
- none

### Enables
- verification-gate-loop-fixes-93c27685
- bolt-execution-finish-isolation-93c27685
- bolt-execution-effort-93c27685
- human-interface-guards-93c27685
- git-model-residuals-93c27685
