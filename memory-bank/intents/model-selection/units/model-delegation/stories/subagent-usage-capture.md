---
id: subagent-usage-capture
unit: model-delegation
intent: model-selection
status: complete
priority: should
created: 2026-10-09T12:52:00.000Z
assigned_bolt: model-delegation-run-records
implemented: true
---

# Story: subagent-usage-capture

## User Story

**As a** project maintainer
**I want** token usage of a finished `aidlc-*` subagent captured by the subagent-stop hook
**So that** cost can be computed without manual entry

Requirement: FR-9

## Acceptance Criteria

- [ ] **Given** a subagent transcript JSONL with usage entries, **When** the hook runs, **Then** input and output tokens are summed and recorded for the role's stage
- [ ] **Given** a transcript without usage, **When** the hook runs, **Then** usage is `null`
- [ ] **Given** an Orca worker with usage in `worker-show --json`, **When** record runs, **Then** usage is taken from it

## Technical Notes

- Branch in `src/hook/subagent-stop.ts`; input field `agent_transcript_path`; sum `message.usage` of assistant lines; record `message.model` as the observed model and note a mismatch with the assigned model. Transcript parsing tolerant to unknown lines.

## Dependencies

### Requires
- run-record-log

### Enables
- None

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Transcript path missing | record with null usage |

## Out of Scope

- Usage of the main session
