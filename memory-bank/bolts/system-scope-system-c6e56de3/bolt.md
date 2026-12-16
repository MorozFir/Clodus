---
id: system-scope-system-c6e56de3
unit: system-scope
intent: toolkit-installer-c6e56de3
type: tdd-verified-construction-bolt
status: planned
stories:
  - system-install
  - system-uninstall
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
  - integrations/installer/src/system/**
  - integrations/installer/test/system/**
  - scripts/install.sh
requires_units:
  - installer-package
blocks: false
verification:
  roles: [security, functional]
  roles_selected_by: Egor Morozov
---

# Bolt: system-scope-system-c6e56de3

## Objective

System installation, upgrade and uninstall with a system install record under `$XDG_DATA_HOME/clodus/`.

## Stories

- system-install
- system-uninstall
