---
id: subagent-model-guard-hook
unit: model-delegation
intent: model-selection
status: complete
priority: must
created: 2026-10-09T12:52:00.000Z
assigned_bolt: model-delegation-executors
implemented: true
---

# Story: subagent-model-guard-hook

## User Story

**As a** project maintainer
**I want** the pre-tool-use hook to enforce the resolved model and effort of `aidlc-*` roles spawned with `Agent`
**So that** a verification role cannot silently run on another model

Requirement: FR-8

## Acceptance Criteria

- [ ] **Given** an `Agent` call for `aidlc-implementer` without `model` while a bolt is active, **When** the hook runs, **Then** it allows with `updatedInput` carrying the resolved model and effort
- [ ] **Given** an `Agent` call with a different `model`, **When** the hook runs, **Then** it denies with a reason naming the expected model
- [ ] **Given** no active bolt or a non-`aidlc-*` subagent, **When** the hook runs, **Then** it allows without changes
- [ ] **Given** `.claude/settings.json`, **When** the matcher is read, **Then** it includes `Agent`

## Technical Notes

- Branch in `src/hook/pre-tool-use.ts`, rules in `src/hook/agent-rules.ts`. `updatedInput` replaces the whole input object: copy all fields. Verified on Claude Code 2.1.295 (design section 6).

## Dependencies

### Requires
- executor-selection

### Enables
- verification-loop-role-models

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Resolution fails | deny with the resolver message |

## Out of Scope

- Hooks for other clients
