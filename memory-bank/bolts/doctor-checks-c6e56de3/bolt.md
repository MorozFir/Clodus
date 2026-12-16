---
id: doctor-checks-c6e56de3
unit: doctor
intent: toolkit-installer-c6e56de3
type: simple-construction-bolt
status: planned
stories:
  - doctor-checks
  - doctor-fix
created: 2026-12-16T13:40:00Z
started: null
completed: null
current_stage: null
stages_completed: []
requires_bolts:
  - system-scope-system-c6e56de3
  - project-scope-project-c6e56de3
  - settings-overlay-loader-c6e56de3
enables_bolts:
  - first-run-setup-master-c6e56de3
  - installer-docs-guide-c6e56de3
owned_paths:
  - integrations/installer/src/doctor/**
  - integrations/installer/test/doctor/**
  - integrations/installer/src/cli/main.ts
  - integrations/installer/test/cli/**
  - integrations/installer/src/system/index.ts
  - integrations/installer/src/project/index.ts
requires_units:
  - system-scope
  - project-scope
  - settings-overlay
blocks: false
---

# Bolt: doctor-checks-c6e56de3

## Objective

`clodus doctor [--json] [--fix]`.

## Stories

- doctor-checks
- doctor-fix
