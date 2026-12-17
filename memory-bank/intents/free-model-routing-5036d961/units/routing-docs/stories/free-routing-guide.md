---
id: free-routing-guide
unit: routing-docs
intent: free-model-routing-5036d961
status: complete
priority: must
created: 2026-12-15T08:21:39.000Z
assigned_bolt: routing-docs-guide-5036d961
implemented: true
---

# Story: free-routing-guide

Requirement: FR-7

## User Story

As a developer, I want documentation of free model routing in both languages, so that I can enable and operate it.

## Acceptance Criteria

- [ ] **AC-1**: `docs/en/model-selection/` and `docs/ru/model-selection/` contain the same sections: purpose, configuration keys with defaults, routing rule and reasons, excluded stages, fallback, cooldown and state file, report fields, discovery command, data-handling notice (free providers may log requests; secrets scan applies).
- [ ] **AC-2**: The configuration example validates with `aidlc-models` config validation.
- [ ] **AC-3**: Links between the new section, the existing model-selection guide and README files resolve.
