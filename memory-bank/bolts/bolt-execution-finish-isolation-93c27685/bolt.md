---
id: bolt-execution-finish-isolation-93c27685
unit: bolt-execution
intent: parallelisation-followups-93c27685
type: tdd-verified-construction-bolt
status: complete
stories:
  - finish-no-worktree-code
  - finish-refused-for-worker
  - worker-completes-record-order
created: 2026-10-30T15:00:00.000Z
started: 2026-11-02T20:00:00.000Z
completed: "2026-11-03T00:16:04Z"
current_stage: null
stages_completed: []
requires_bolts:
  - verification-gate-single-review-93c27685
enables_bolts:
  - bolt-execution-run-state-93c27685
owned_paths:
  - integrations/specsmd/src/run/finish.ts
  - integrations/specsmd/src/run/finish.test.ts
  - integrations/specsmd/src/run/integration.ts
  - integrations/specsmd/src/run/integration.test.ts
  - .specsmd/aidlc/scripts/bolt-complete.cjs
  - third_party/specsmd/patches/coordinator-loop-skills.patch
  - third_party/specsmd/UPSTREAM.yaml
  - integrations/specsmd/src/run/cli.ts
  - integrations/specsmd/src/run/cli.test.ts
  - integrations/specsmd/src/run/brief.ts
  - integrations/specsmd/src/run/brief.test.ts
  - integrations/specsmd/src/run/wiring-routing.test.ts
  - integrations/specsmd/src/run/launch.test.ts
  - integrations/specsmd/src/run/integration-fixes.test.ts
  - integrations/specsmd/src/run/findings-r2.test.ts
  - integrations/specsmd/test/vendored-git-wiring-construction.test.ts
  - integrations/specsmd/testdata/bolt-execution-finish-isolation-93c27685/**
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
  branch: bolt/bolt-execution-finish-isolation-93c27685
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-bolt-execution-finish-isolation-93c27685
  base_commit: d2e6da9df40c2a664d6c4f33ab5b587350cbd245
---

# Bolt: bolt-execution-finish-isolation-93c27685

## Overview

`aidlc-run finish` runs no code of the bolt worktree, is refused for a worker and follows the order worker-completes / coordinator-finishes.

## Objective

`aidlc-run finish` runs no code of the bolt worktree, is refused for a worker and follows the order worker-completes / coordinator-finishes. Findings listed for the unit in `requirements.md` are settled by the settlement rule.

## Stories Included

- **finish-no-worktree-code**: `aidlc-run finish` never to execute code of the bolt worktree (Must)
- **finish-refused-for-worker**: `aidlc-run finish` refused under `AIDLC_ROLE=worker` before any write (Must)
- **worker-completes-record-order**: the order "worker completes the record, coordinator finishes" implemented and described (Must)

## Bolt Type

**Type**: tdd-verified-construction-bolt

## Expected Outputs

- finish without worktree code
- worker refusal
- ordered completion
- repro tests that fail before the change, implementation notes with the settlement of every listed finding

## Dependencies

### Bolt Dependencies
- **verification-gate-single-review-93c27685** (Required)

### Enables
- bolt-execution-run-state-93c27685
