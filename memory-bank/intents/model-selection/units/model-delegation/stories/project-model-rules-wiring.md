---
id: project-model-rules-wiring
unit: model-delegation
intent: model-selection
status: complete
priority: must
created: 2026-10-09T12:52:00.000Z
assigned_bolt: model-delegation-aidlc-wiring
implemented: true
---

# Story: project-model-rules-wiring

## User Story

**As a** project maintainer
**I want** initial project rules for Clodus and the hook matcher wired
**So that** the repository uses model selection from the first bolt after this intent

Requirement: FR-4

## Acceptance Criteria

- [ ] **Given** `memory-bank/model-selection.yaml`, **When** doctor runs, **Then** it validates and every built-in stage resolves
- [ ] **Given** `.claude/settings.json`, **When** the hooks are read, **Then** `PreToolUse` matcher includes `Agent`
- [ ] **Given** `aidlc-sync verify`, **When** it runs, **Then** it passes with the new patch and overlay

## Technical Notes

- Initial rules: `verify.security-verifier` `min_tier: deep`, `discovery.max_age_days: 30`; the `clients` section is produced by running `model-setup` (discovery) for `claude-code`, not written by hand; price table entries for the discovered models.

## Dependencies

### Requires
- init-model-discovery-step
- construction-stage-delegation

### Enables
- None

## Out of Scope

- Rules for other repositories
