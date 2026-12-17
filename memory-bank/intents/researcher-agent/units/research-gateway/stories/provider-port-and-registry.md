---
id: provider-port-and-registry
unit: research-gateway
intent: researcher-agent
status: complete
priority: must
created: 2026-10-09T12:40:00.000Z
assigned_bolt: research-gateway-routing
implemented: true
---

# Story: provider-port-and-registry

## User Story

**As a** module author
**I want** a provider port with capabilities per source class and an fx registry
**So that** new providers are added with one adapter and registration

## Acceptance Criteria

- [ ] **Given** an adapter implementing the port and registered via fx, **When** clodus starts, **Then** the registry lists it with its id, supported classes, `requires_credential` flag and cost model
- [ ] **Given** a test adapter registered only in a test, **When** routed, **Then** it serves calls without code changes outside its package
- [ ] **Given** a keyed provider whose credential does not resolve, **When** the registry builds the enabled set, **Then** the provider is disabled with reason `no-credential`
- [ ] **Given** a provider not listed in config `research.providers`, **When** the enabled set is built, **Then** it is disabled with reason `not-selected`

## Technical Notes

- Port declared in the consuming package (ports and adapters standard).

## Dependencies

### Requires
- config-and-credentials

### Enables
- class-routing-and-fallback
- keyless-baseline-providers
- self-hosted-extraction-backends

## Edge Cases

- Covered by the acceptance criteria
