---
id: bolt-execution-run-state-93c27685
unit: bolt-execution
intent: parallelisation-followups-93c27685
type: tdd-verified-construction-bolt
status: complete
stories:
  - run-start-admission-lock
  - run-finish-integration-state
  - run-named-causes
created: 2026-10-30T15:00:00.000Z
started: 2026-11-03T00:30:00.000Z
completed: "2026-11-03T02:09:23Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-11-03T01:10:00.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-11-03T02:00:00.000Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-11-03T03:00:00.000Z
    artifact: vc-03-implementation-notes.md
  - name: verify
    completed: 2026-11-03T04:50:00.000Z
    artifact: review-findings.md
requires_bolts:
  - bolt-execution-finish-isolation-93c27685
enables_bolts:
  - human-interface-question-path-93c27685
owned_paths:
  - integrations/specsmd/src/run/finish.ts
  - integrations/specsmd/src/run/finish.test.ts
  - integrations/specsmd/src/run/integration.ts
  - integrations/specsmd/src/run/integration.test.ts
  - integrations/specsmd/src/run/brief.ts
  - integrations/specsmd/src/run/brief.test.ts
  - integrations/specsmd/src/hook/worker-profile.ts
  - integrations/specsmd/src/hook/worker-profile.test.ts
  - integrations/specsmd/src/run/start.ts
  - integrations/specsmd/src/run/start.test.ts
  - integrations/specsmd/src/run/admission.ts
  - integrations/specsmd/src/run/admission.test.ts
  - integrations/specsmd/src/run/run-state.ts
  - integrations/specsmd/src/run/launch.ts
  - integrations/specsmd/src/run/launch.test.ts
  - integrations/specsmd/src/run/subagent.ts
  - integrations/specsmd/src/run/types.ts
  - integrations/specsmd/src/run/cli.ts
  - integrations/specsmd/src/run/cli.test.ts
  - integrations/specsmd/src/run/scheduler/**
  - integrations/specsmd/src/run/questions/commit-events.ts
  - integrations/specsmd/src/run/questions/commit-events.test.ts
  - integrations/specsmd/src/schema/run-state.schema.json
  - integrations/specsmd/testdata/bolt-execution-run-state-93c27685/**
requires_units: []
blocks: true
complexity:
  avg_complexity: 3
  avg_uncertainty: 2
  max_dependencies: 2
  testing_scope: 2
verification:
  stub_files: []
models:
  complexity:
    level: high
    source: rubric
    score: 9
    risk:
      - public-interface
    rationale: score 9 (3+2+2+2), risk public-interface -> medium+1
    override_reason: null
  pin: null
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/bolt-execution-run-state-93c27685
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-bolt-execution-run-state-93c27685
  base_commit: 4d86d6f78a45e89df29578233b26ece96830ec89
---

# Bolt: bolt-execution-run-state-93c27685

## Overview

Admission under one lock, serialized finishes, exact integration outcome and named causes in `aidlc-run`.

## Objective

Admission under one lock, serialized finishes, exact integration outcome and named causes in `aidlc-run`. Findings listed for the unit in `requirements.md` are settled by the settlement rule.

## Stories Included

- **run-start-admission-lock**: admission and recording of a start under one lock (Must)
- **run-finish-integration-state**: finishes serialized per topic worktree and the integration outcome recorded exactly (Must)
- **run-named-causes**: named causes instead of raw errors (Should)

## Bolt Type

**Type**: tdd-verified-construction-bolt

## Expected Outputs

- lock around start
- integration state
- named failure causes
- repro tests that fail before the change, implementation notes with the settlement of every listed finding

## Dependencies

### Bolt Dependencies
- **bolt-execution-finish-isolation-93c27685** (Required)

### Enables
- human-interface-question-path-93c27685
