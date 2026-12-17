---
id: outbound-secret-guard
unit: research-gateway
intent: researcher-agent
status: complete
priority: must
created: 2026-10-09T12:40:00.000Z
assigned_bolt: research-gateway-guard
implemented: true
---

# Story: outbound-secret-guard

## User Story

**As a** security-conscious developer
**I want** queries and URLs scanned for secrets before leaving the machine
**So that** credentials never reach external providers

## Acceptance Criteria

- [ ] **Given** a query containing a string matching a secret rule (gitleaks-style), **When** an external provider would be called, **Then** the call is rejected with reason `secret-detected` and the rule id, without echoing the secret
- [ ] **Given** a clean query, **When** guarded, **Then** it passes unchanged
- [ ] **Given** a URL with a secret in its query string, **When** fetched, **Then** it is rejected the same way

## Technical Notes

- Reuse the project secret detector rules (system-architecture: secret redaction).

## Dependencies

### Requires
- class-routing-and-fallback

### Enables
- cross-client-e2e

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| false positive on a hash-like token | documented allow-list pattern in config |
