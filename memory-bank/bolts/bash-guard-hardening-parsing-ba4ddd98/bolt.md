---
id: bash-guard-hardening-parsing-ba4ddd98
unit: bash-guard-hardening
intent: git-workflow-followups-ba4ddd98
type: tdd-verified-construction-bolt
status: complete
stories:
  - guard-parsing-deferred-findings
  - hook-mode-umask
created: 2026-10-11T13:30:00.000Z
started: 2026-10-11T13:18:30.000Z
completed: "2026-10-11T19:30:24Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-11T13:23:00.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-10-11T14:20:27.000Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-10-11T15:46:38.000Z
    artifact: vc-03-implementation-notes.md
  - name: verify
    completed: 2026-10-11T19:25:00.000Z
    artifact: review-findings.md
  - name: report
    completed: 2026-10-11T19:30:24.000Z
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
  - integrations/specsmd/src/hook/**
  - integrations/specsmd/githooks/**
  - integrations/specsmd/src/git/commands/hooks*.ts
git:
  provider: orca
  branch: fix/git-workflow-followups--construction--bash-guard-hardening-parsing--git-workflow-followups-ba4ddd98
  worktree: /home/morozfir/orca/workspaces/Clodus/fix-git-workflow-followups-construction-bash-guard-hardening-parsing-git-workflow-followups-ba4ddd98
  base_commit: a6fea6f37979e28621c5a2d02a13498e81271ac0
  integrated_commit: 9268d7f2e7644a22b32f1b0eeb3d8833b39b5bcd
---

# Bolt: bash-guard-hardening-parsing-ba4ddd98

## Overview

Bash guard parsing hardening and the umask-independent hook mode test. Owned paths are fixed in the plan (CP-A).

## Stories Included

- **guard-parsing-deferred-findings**: every deferred finding of the Bash guard and repository hooks closed or accepted with a test
- **hook-mode-umask**: the hook file mode test passes with any checkout umask
