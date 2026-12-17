---
id: internal-source-research
unit: researcher-agent
intent: researcher-agent
status: complete
priority: must
created: 2026-10-09T12:40:00.000Z
assigned_bolt: researcher-agent-definition
implemented: true
---

# Story: internal-source-research

## User Story

**As a** developer asking about this project
**I want** the researcher to search the repository and `memory-bank/` first and cite `path:line`
**So that** answers about the project are grounded and do not leak queries outside

## Acceptance Criteria

- [ ] **Given** a question answerable from the repository, **When** the agent runs in Claude Code, **Then** the report cites `path:line` sources only and the audit log has no external call for the session
- [ ] **Given** a mixed question, **When** answered, **Then** internal findings are cited as `path:line` and external ones by URL
- [ ] **Given** the client-capability map, **When** rendering for a client, **Then** internal search instructions name that client's file tools

## Technical Notes

- Scenario fixtures with expected citation types; evaluated by the e2e harness.

## Dependencies

### Requires
- canonical-agent-definition

### Enables
- cross-client-e2e

## Edge Cases

- Covered by the acceptance criteria
