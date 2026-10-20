---
id: checkpoint-reject-gate-eaffd9bd
unit: checkpoint-reject
intent: gate-checkpoint-reject-eaffd9bd
type: tdd-verified-construction-bolt
status: complete
stories:
  - reject-tests-checkpoint
  - reject-plan-and-report-checkpoints
  - record-checkpoint-rejection
  - guard-checkpoint-reject
created: 2026-10-09T12:42:17.000Z
started: 2026-10-09T12:50:03.000Z
completed: "2026-10-09T21:42:27Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-09T12:51:28.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-10-09T13:01:21.000Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-10-09T20:29:44.000Z
    artifact: vc-03-implementation-notes.md
  - name: verify
    completed: 2026-10-09T21:05:38.000Z
    artifact: review-findings.md
  - name: report
    completed: 2026-10-09T21:42:27Z
    artifact: vc-04-verification-report.md
requires_bolts: []
enables_bolts:
  - checkpoint-reject-docs-eaffd9bd
requires_units: []
blocks: false
complexity:
  avg_complexity: 2
  avg_uncertainty: 1
  max_dependencies: 2
  testing_scope: 2
executor: opus
work_branch: fix/gate-checkpoint-reject--construction--checkpoint-reject-gate--gate-checkpoint-reject-eaffd9bd
owned_paths:
  - integrations/specsmd/src/gate/loop/commands-lifecycle.ts
  - integrations/specsmd/src/gate/loop/phases.ts
  - integrations/specsmd/src/gate/loop/gate-cli.ts
  - integrations/specsmd/src/gate/loop/state.ts
  - integrations/specsmd/src/gate/loop/types.ts
  - integrations/specsmd/src/gate/tests/lock.ts
  - integrations/specsmd/src/schema/loop-state.schema.json
  - integrations/specsmd/src/hook/bash-rules.ts
  - integrations/specsmd/testdata/checkpoint-reject-gate-eaffd9bd/**
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

# Bolt: checkpoint-reject-gate-eaffd9bd

## Overview

`aidlc-gate checkpoint --reject` for CP-A, CP-B and CP-C; CP-B reject reopens test authoring with the unapproved lock archived.

## Stories Included

- **reject-tests-checkpoint**: `aidlc-gate checkpoint --name tests --reject` to reopen test authoring (Must, FR-1)
- **reject-plan-and-report-checkpoints**: `checkpoint --name plan|report --reject` to record a rejection without changing the phase (Must, FR-2)
- **record-checkpoint-rejection**: every rejection recorded in the loop state history and reflected by `status` and `next` (Must, FR-3)
- **guard-checkpoint-reject**: `checkpoint --reject` to be human-only (Must, FR-4)

## Expected Outputs

- `integrations/specsmd/src/gate/loop/commands-lifecycle.ts`
- `integrations/specsmd/src/gate/loop/phases.ts`
- `integrations/specsmd/src/gate/loop/gate-cli.ts`
- `integrations/specsmd/src/gate/loop/state.ts`
- `integrations/specsmd/src/gate/loop/types.ts`
- `integrations/specsmd/src/gate/tests/lock.ts`
- `integrations/specsmd/src/schema/loop-state.schema.json`
- `integrations/specsmd/src/hook/bash-rules.ts`
- `integrations/specsmd/testdata/checkpoint-reject-gate-eaffd9bd/**`

## Dependencies

- None
