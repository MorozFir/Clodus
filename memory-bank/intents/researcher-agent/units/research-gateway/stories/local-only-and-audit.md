---
id: local-only-and-audit
unit: research-gateway
intent: researcher-agent
status: complete
priority: must
created: 2026-10-09T12:40:00.000Z
assigned_bolt: research-gateway-guard
implemented: true
---

# Story: local-only-and-audit

## User Story

**As a** developer in a closed network
**I want** a mode that disables all external providers and an audit entry per external call
**So that** external traffic is controllable and traceable

## Acceptance Criteria

- [ ] **Given** `security.local_only: true`, **When** any research tool is called, **Then** no external request is made and the result states `local-only`
- [ ] **Given** an external provider call, **When** it completes or fails, **Then** an audit line records tool, provider, argument hash, status and cost without query content
- [ ] **Given** a provider not in `security.provider_allowlist` when the list is set, **When** routed, **Then** it is skipped with reason `not-allowed`

## Technical Notes

- None

## Dependencies

### Requires
- class-routing-and-fallback
- audit-log-and-state

### Enables
- None

## Edge Cases

- Covered by the acceptance criteria
