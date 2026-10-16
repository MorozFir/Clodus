---
id: aidlc-agent-delegation
unit: researcher-agent
intent: researcher-agent
status: complete
priority: must
created: 2026-10-09T12:40:00Z
assigned_bolt: researcher-agent-integration
implemented: true
---

# Story: aidlc-agent-delegation

## User Story

**As a** Inception and Construction agents
**I want** instructions to delegate external research to the researcher
**So that** requirements and technology choices rely on cited research

## Acceptance Criteria

- [x] **Given** the materialized inception and construction agent files, **When** inspected, **Then** they reference the researcher for external research with the expected inputs and report usage
- [x] **Given** the change, **When** `aidlc-sync verify` and `aidlc-sync status` run, **Then** the change is a recorded patch `researcher-delegation` and verification passes

## Technical Notes

- Changes to upstream-named files only through `aidlc-sync patch record`.

## Dependencies

### Requires
- client-form-rendering

### Enables
- None

## Edge Cases

- Covered by the acceptance criteria
