---
id: checkpoint-reject-vitest-root-eaffd9bd
unit: checkpoint-reject
intent: gate-checkpoint-reject-eaffd9bd
type: simple-construction-bolt
status: complete
stories:
  - root-vitest-config
created: 2026-10-09T20:02:08.000Z
started: 2026-10-09T20:02:08.000Z
completed: "2026-10-09T20:23:38Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-09T20:07:30.000Z
    artifact: implementation-plan.md
  - name: implement
    completed: 2026-10-09T20:07:30.000Z
    artifact: implementation-walkthrough.md
  - name: test
    completed: 2026-10-09T20:15:25.000Z
    artifact: test-walkthrough.md
requires_bolts: []
enables_bolts:
  - checkpoint-reject-gate-eaffd9bd
requires_units: []
blocks: false
complexity:
  avg_complexity: 1
  avg_uncertainty: 1
  max_dependencies: 1
  testing_scope: 2
executor: opus
work_branch: fix/gate-checkpoint-reject--construction--checkpoint-reject-vitest-root--gate-checkpoint-reject-eaffd9bd
owned_paths:
  - vitest.config.ts
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

# Bolt: checkpoint-reject-vitest-root-eaffd9bd

## Overview

Root `vitest.config.ts` so that gate commands run from the repository root collect only the package tests (FR-7).
Type `simple-construction-bolt`: a configuration file without code; its checks are the commands of the profile.

## Stories Included

- **root-vitest-config**: gate test commands run from the root collect only the package tests (Must, FR-7)
