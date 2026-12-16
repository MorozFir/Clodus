---
id: system-scope-system-c6e56de3
unit: system-scope
intent: toolkit-installer-c6e56de3
type: simple-construction-bolt
status: complete
stories:
  - system-install
  - system-uninstall
created: 2026-12-16T13:40:00.000Z
started: 2026-12-16T14:00:00.000Z
completed: "2026-12-16T20:16:56Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-12-16T14:10:00.000Z
    artifact: implementation-plan.md
  - name: implement
    completed: 2026-12-16T14:30:00.000Z
    artifact: implementation-walkthrough.md
  - name: test
    completed: 2026-12-16T14:40:00.000Z
    artifact: test-walkthrough.md
requires_bolts:
  - installer-package-package-c6e56de3
enables_bolts:
  - doctor-checks-c6e56de3
  - installer-docs-guide-c6e56de3
owned_paths:
  - integrations/installer/src/system/**
  - integrations/installer/test/system/**
  - scripts/install.sh
requires_units:
  - installer-package
blocks: false
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/system-scope-system-c6e56de3
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-system-scope-system-c6e56de3
  base_commit: b76f93968f484d1ad741630b1231b895a3428e42
---

# Bolt: system-scope-system-c6e56de3

## Objective

System installation, upgrade and uninstall with a system install record under `$XDG_DATA_HOME/clodus/`.

## Stories

- system-install
- system-uninstall
