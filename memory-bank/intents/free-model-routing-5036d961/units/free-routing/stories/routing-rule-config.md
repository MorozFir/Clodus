---
id: routing-rule-config
unit: free-routing
intent: free-model-routing-5036d961
status: complete
priority: must
created: 2026-12-15T08:21:39.000Z
assigned_bolt: free-routing-resolve-5036d961
implemented: true
---

# Story: routing-rule-config

Requirement: FR-2, FR-3

## User Story

As a developer, I want a `free_routing` block in the project rules, so that I control which simple stages may use free models.

## Acceptance Criteria

- [ ] **AC-1**: Given `free_routing: { enabled, stages, cooldown_minutes }`, when the config is validated, then types are checked; defaults are `enabled: false`, `stages: [construction.worker, construction.spike.document, construction.tdd.report]`, `cooldown_minutes: 60`.
- [ ] **AC-2**: Given `verify.security-verifier` or a stage with `constraints.stages.<key>.min_tier: deep` in `free_routing.stages`, when the config is validated, then validation fails with a message naming the stage.
- [ ] **AC-3**: Given an unknown stage key in `free_routing.stages`, when the config is validated, then validation fails naming the key.
- [ ] **AC-4**: Given `cooldown_minutes` outside 1..1440, when validated, then validation fails.
