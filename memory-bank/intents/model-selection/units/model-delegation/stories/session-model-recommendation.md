---
id: session-model-recommendation
unit: model-delegation
intent: model-selection
status: complete
priority: should
created: 2026-10-09T12:52:00.000Z
assigned_bolt: model-delegation-aidlc-wiring
implemented: true
---

# Story: session-model-recommendation

## User Story

**As a** developer
**I want** master, inception and operations agents to show the recommended model of the current interactive stage when it differs from the session
**So that** I can switch the session model for planning work deliberately

Requirement: FR-8

## Acceptance Criteria

- [ ] **Given** the patched agent definitions, **When** an agent is activated, **Then** it runs `resolve` for its stage and prints the recommendation when the model differs
- [ ] **Given** resolution fails, **When** an agent is activated, **Then** a one-line warning is shown and work continues

## Technical Notes

- Patch `model-selection`.

## Dependencies

### Requires
- resolve-command

### Enables
- None

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Session model unknown | recommendation printed without comparison |

## Out of Scope

- Switching the session model automatically
