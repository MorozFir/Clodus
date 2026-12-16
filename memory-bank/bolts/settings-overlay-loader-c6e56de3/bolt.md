---
id: settings-overlay-loader-c6e56de3
unit: settings-overlay
intent: toolkit-installer-c6e56de3
type: tdd-verified-construction-bolt
status: planned
stories:
  - local-overlay-loader
  - key-classification
created: 2026-12-16T13:40:00Z
started: null
completed: null
current_stage: null
stages_completed: []
requires_bolts: []
enables_bolts:
  - doctor-checks-c6e56de3
  - first-run-setup-master-c6e56de3
  - installer-docs-guide-c6e56de3
owned_paths:
  - integrations/specsmd/src/shared/settings-overlay*
  - integrations/specsmd/src/git/config*
  - integrations/specsmd/src/git/config/**
  - integrations/specsmd/src/run/execution-config*
  - integrations/specsmd/src/autonomy/**
  - integrations/specsmd/test/**
requires_units: []
blocks: false
verification:
  roles: [security, functional]
  roles_selected_by: Egor Morozov
---

# Bolt: settings-overlay-loader-c6e56de3

## Objective

One loader that applies `memory-bank/<name>.local.yaml` over `memory-bank/<name>.yaml` with a key classification.

## Stories

- local-overlay-loader
- key-classification
