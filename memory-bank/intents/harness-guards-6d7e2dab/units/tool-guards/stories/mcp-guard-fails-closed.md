---
id: mcp-guard-fails-closed
unit: tool-guards
intent: harness-guards-6d7e2dab
status: complete
priority: must
created: 2026-11-06T15:43:38.000Z
assigned_bolt: tool-guards-mcp-policy-6d7e2dab
implemented: true
---

# Story: mcp-guard-fails-closed

## User Story

**As a** a developer
**I want** any failure of the rule to end in a deny
**So that** a broken guard does not open the door

## Acceptance Criteria

- [ ] **Given** a missing, unreadable or invalid policy file, **When** an MCP tool is called, **Then** it is denied and the reason names the file and the error
- [ ] **Given** an unexpected exception in the rule, **When** an MCP tool is called, **Then** the output is a deny

## Technical Notes

- A crashing hook fails open by default, so the error path needs its own test.

## Dependencies

### Requires
- mcp-write-denied

### Enables
- none
