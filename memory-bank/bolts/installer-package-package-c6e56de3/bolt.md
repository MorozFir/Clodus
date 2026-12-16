---
id: installer-package-package-c6e56de3
unit: installer-package
intent: toolkit-installer-c6e56de3
type: tdd-verified-construction-bolt
status: planned
stories:
  - package-layout
  - template-manifest
created: 2026-12-16T13:40:00Z
started: null
completed: null
current_stage: null
stages_completed: []
requires_bolts: []
enables_bolts: 
  - installer-package-package-c6e56de3
  - installer-package-package-c6e56de3
  - installer-package-package-c6e56de3
owned_paths:
  - package.json
  - package-lock.json
  - integrations/installer/package.json
  - integrations/installer/tsconfig*.json
  - integrations/installer/src/cli/**
  - integrations/installer/src/templates/**
  - integrations/installer/test/cli/**
requires_units: []
blocks: false
---

# Bolt: installer-package-package-c6e56de3

## Objective

npm package `clodus` with the Node front end `clodus`, the built `aidlc-*` tools and the project template set described by a template manifest.

## Stories

- package-layout
- template-manifest
