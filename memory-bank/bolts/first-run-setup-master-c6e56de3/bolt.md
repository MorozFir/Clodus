---
id: first-run-setup-master-c6e56de3
unit: first-run-setup
intent: toolkit-installer-c6e56de3
type: simple-construction-bolt
status: planned
stories:
  - split-setup-detection
  - personal-setup-skill
created: 2026-12-16T13:40:00Z
started: null
completed: null
current_stage: null
stages_completed: []
requires_bolts:
  - settings-overlay-loader-c6e56de3
  - doctor-checks-c6e56de3
enables_bolts:
  - installer-docs-guide-c6e56de3
owned_paths:
  - .specsmd/aidlc/agents/master-agent.md
  - .specsmd/aidlc/skills/master/**
  - .claude/commands/specsmd-master-agent.md
  - third_party/specsmd/patches/**
  - third_party/specsmd/mapping*
  - third_party/specsmd/UPSTREAM.yaml
  - integrations/installer/src/templates/manifest.json
requires_units:
  - settings-overlay
  - doctor
blocks: false
---

# Bolt: first-run-setup-master-c6e56de3

## Objective

Master agent activation performs project setup and personal setup separately.

## Stories

- split-setup-detection
- personal-setup-skill
