---
id: harness-followups-event-log-switch-6d7e2dab
unit: harness-followups
intent: harness-guards-6d7e2dab
type: simple-construction-bolt
status: planned
stories:
  - event-log-switch
created: 2026-12-14T20:30:00Z
started: null
completed: null
current_stage: null
stages_completed: []
requires_bolts: []
enables_bolts:
  - guards-docs-sync-6d7e2dab
owned_paths:
  - integrations/specsmd/src/**
  - integrations/specsmd/test/**
  - memory-bank/execution.yaml
  - docs/en/**
  - docs/ru/**
requires_units: []
blocks: true
---

# Bolt: harness-followups-event-log-switch-6d7e2dab

Developer decision 2026-12-14: switch off the per-action audit logs in the tools. Simplified process: no TDD gate, no review rounds; targeted tests only, the full suite runs once at the intent boundary.
