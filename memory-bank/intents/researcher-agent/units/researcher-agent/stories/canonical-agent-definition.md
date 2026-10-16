---
id: canonical-agent-definition
unit: researcher-agent
intent: researcher-agent
status: complete
priority: must
created: 2026-10-09T12:40:00.000Z
assigned_bolt: researcher-agent-definition
implemented: true
---

# Story: canonical-agent-definition

## User Story

**As a** maintainer of agents
**I want** one client-neutral definition of the researcher: role, method, tool policy and output contract
**So that** all clients run the same agent behavior

## Acceptance Criteria

- [ ] **Given** `agents/researcher/`, **When** inspected, **Then** it contains the role, research method (plan, internal-first search, external search per class, fetch, cross-check, report, verify), tool usage policy, untrusted-content rule and output contract referencing the report schema
- [ ] **Given** the definition, **When** linted by the renderer, **Then** every referenced tool name exists in the `research` tool set or in a declared client capability
- [ ] **Given** the definition, **When** inspected, **Then** it instructs to run citation verification before returning and to stop external search when the question is answered internally

## Technical Notes

- Prompt practices from `memory-bank/intents/verification-agents/research/prompting-and-agent-architecture.md`.

## Dependencies

### Requires
- report-schema-and-validation

### Enables
- client-form-rendering

## Edge Cases

- Covered by the acceptance criteria
