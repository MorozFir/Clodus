---
unit: settings-overlay
intent: toolkit-installer-c6e56de3
phase: inception
status: stories-defined
unit_type: cli
default_bolt_type: simple-construction-bolt
created: 2026-12-16T13:40:00Z
updated: 2026-12-16T13:40:00Z
---

# Unit Brief: settings-overlay

## Purpose

One loader that applies `memory-bank/<name>.local.yaml` over `memory-bank/<name>.yaml` with a key classification.

## Scope

`integrations/specsmd/src/shared/`, loaders of `git.yaml`, `execution.yaml` and the autonomy settings file; existing `model-selection.local.yaml` handling kept compatible.

## Assigned Requirements

FR-5

## Dependencies

none

## Stories

- local-overlay-loader (Must)
- key-classification (Must)

Bolt type: `simple-construction-bolt` for all bolts of this intent (developer decision 2026-12-16).
