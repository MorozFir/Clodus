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
  - settings-overlay-loader-c6e56de3
  - settings-overlay-loader-c6e56de3
  - settings-overlay-loader-c6e56de3
owned_paths:
  - integrations/specsmd/src/shared/settings-overlay*
  - integrations/specsmd/src/git/config*
  - integrations/specsmd/src/run/execution-config*
  - integrations/specsmd/src/autonomy/**
  - integrations/specsmd/test/**
requires_units: []
blocks: false
---

# Bolt: settings-overlay-loader-c6e56de3

## Objective

One loader that applies `memory-bank/<name>.local.yaml` over `memory-bank/<name>.yaml` with a key classification.

## Stories

- local-overlay-loader
- key-classification
