---
id: keyless-baseline-providers
unit: research-gateway
intent: researcher-agent
status: complete
priority: must
created: 2026-10-09T12:40:00.000Z
assigned_bolt: research-gateway-keyless-providers
implemented: true
---

# Story: keyless-baseline-providers

## User Story

**As a** developer without any keys
**I want** the free providers selected by the decision report implemented (self-hosted SearXNG and free public APIs, keyless or with a free key)
**So that** research works with zero credentials and zero cost

## Acceptance Criteria

- [ ] **Given** the decision report, **When** this bolt completes, **Then** every free provider listed there has an adapter with recorded-response contract tests; every adapter honours context cancellation and provider errors are logged without query content (carry-over f-16a98f9597e3, f-90beec38dd90)
- [ ] **Given** no credentials and SearXNG configured, **When** each research tool is called, **Then** results come from keyless and self-hosted providers; keyed free providers (Context7, GitHub token) are used only when their key resolves
- [ ] **Given** default config, **When** generated, **Then** per-class order equals the decision report

## Technical Notes

- Set from the approved decision report: arXiv (papers primary), DeepWiki (docs and code primary, repository-scoped, MCP client), Context7 (docs second, free key; 'no documentation matched' is an empty result), GitHub search (code fallback; token from env; 503 retryable). SearXNG is implemented by research-gateway-self-hosted-backends.
- Contract tests use recorded fixtures; no network in tests.

## Dependencies

### Requires
- provider-port-and-registry
- tool-decision-report

### Enables
- self-hosted-services-selection
- cross-client-e2e

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| optional GitHub token present | used for higher rate limits; still keyless when absent |
