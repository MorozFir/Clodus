---
id: project-scope-project-c6e56de3
unit: project-scope
intent: toolkit-installer-c6e56de3
type: simple-construction-bolt
status: planned
stories:
  - project-install
  - project-upgrade
  - gitignore-block
created: 2026-12-16T13:40:00Z
started: null
completed: null
current_stage: null
stages_completed: []
requires_bolts:
  - installer-package-package-c6e56de3
enables_bolts:
  - doctor-checks-c6e56de3
  - installer-docs-guide-c6e56de3
owned_paths:
  - integrations/installer/src/project/**
  - integrations/installer/test/project/**
requires_units:
  - installer-package
blocks: false
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/project-scope-project-c6e56de3
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-project-scope-project-c6e56de3
  base_commit: b76f93968f484d1ad741630b1231b895a3428e42
---

# Bolt: project-scope-project-c6e56de3

## Objective

Project files from the template set, project install manifest, upgrade with local-modification detection, `.gitignore` block.

## Stories

- project-install
- project-upgrade
- gitignore-block
