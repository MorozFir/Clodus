---
id: orca-live-check-smoke-ba4ddd98
unit: orca-live-check
intent: git-workflow-followups-ba4ddd98
type: tdd-verified-construction-bolt
status: complete
stories:
  - orca-provider-live-smoke
  - inception-commit-paths
created: 2026-10-11T13:30:00.000Z
started: 2026-10-11T13:50:00.000Z
completed: "2026-10-11T16:12:32Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-11T14:10:00.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-10-11T15:30:00.000Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-10-11T19:10:00.000Z
    artifact: vc-03-implementation-notes.md
  - name: verify
    completed: 2026-10-11T19:25:00.000Z
    artifact: review-findings.md
  - name: report
    completed: 2026-10-11T19:35:00.000Z
    artifact: vc-04-verification-report.md
requires_bolts: []
enables_bolts: []
requires_units: []
blocks: false
complexity:
  avg_complexity: 2
  avg_uncertainty: 2
  max_dependencies: 1
  testing_scope: 2
executor: sonnet
owned_paths:
  - integrations/specsmd/src/git/worktree/**
  - integrations/specsmd/src/git/commands/integrate*.ts
  - integrations/specsmd/src/git/commands/commit*.ts
  - integrations/specsmd/testdata/orca/**
git:
  provider: orca
  branch: fix/git-workflow-followups--construction--orca-live-check-smoke--git-workflow-followups-ba4ddd98
  worktree: /home/morozfir/orca/workspaces/Clodus/fix-git-workflow-followups-construction-orca-live-check-smoke-git-workflow-followups-ba4ddd98
  base_commit: a6fea6f37979e28621c5a2d02a13498e81271ac0
  integrated_commit: 836bfc0ff0a3cee647c064c3523856349a3ae505
---

# Bolt: orca-live-check-smoke-ba4ddd98

## Overview

Live check of the Orca provider of aidlc-git. Owned paths are fixed in the plan (CP-A).

## Stories Included

- **orca-provider-live-smoke**: the Orca provider checked against a live runtime
- **inception-commit-paths**: inception stage commit includes the planned bolts and the story index
