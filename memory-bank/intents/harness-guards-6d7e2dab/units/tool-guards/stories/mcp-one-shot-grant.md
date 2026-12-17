---
id: mcp-one-shot-grant
unit: tool-guards
intent: harness-guards-6d7e2dab
status: complete
priority: must
created: 2026-11-06T15:43:38.000Z
assigned_bolt: tool-guards-mcp-grant-6d7e2dab
implemented: true
---

# Story: mcp-one-shot-grant

## User Story

**As a** a developer
**I want** to allow one denied call from my terminal
**So that** I can do a real write without disabling the guard

## Acceptance Criteria

- [ ] **Given** a denied call, **When** the denial is shown, **Then** it prints the exact `aidlc-run mcp grant --tool <name>` command
- [ ] **Given** a grant, **When** the named tool is called once in the main session, **Then** the call passes and the grant is consumed
- [ ] **Given** a consumed grant or one older than 15 minutes, **When** the tool is called, **Then** it is denied
- [ ] **Given** a grant, **When** a worker or a subagent calls the tool, **Then** it is denied
- [ ] **Given** the command run by an agent, **When** the hook checks it, **Then** it is denied, and under a worker marker the command refuses by itself
- [ ] **Given** a grant and its use, **When** they happen, **Then** the event log gains tool, developer and time

## Technical Notes

- Grant state lives in a git-ignored file; extend `.gitignore`.
- Follow the `!` rule of `aidlc-run autonomy set`.

## Dependencies

### Requires
- mcp-write-denied

### Enables
- none
