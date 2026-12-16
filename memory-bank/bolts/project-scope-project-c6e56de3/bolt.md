---
id: project-scope-project-c6e56de3
unit: project-scope
intent: toolkit-installer-c6e56de3
type: tdd-verified-construction-bolt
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
verification:
  roles: [security, functional]
  roles_selected_by: Egor Morozov
---

# Bolt: project-scope-project-c6e56de3

## Objective

Project files from the template set, project install manifest, upgrade with local-modification detection, `.gitignore` block.

## Stories

- project-install
- project-upgrade
- gitignore-block
