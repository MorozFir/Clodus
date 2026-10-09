---
id: keyless-baseline-providers
unit: research-gateway
intent: researcher-agent
status: draft
priority: must
created: 2026-10-09T12:40:00Z
assigned_bolt: research-gateway-keyless-providers
implemented: false
---

# Story: keyless-baseline-providers

## User Story

**As a** developer without paid keys
**I want** the keyless providers selected by the decision report implemented
**So that** research works with zero paid credentials

## Acceptance Criteria

- [ ] **Given** the decision report, **When** this bolt completes, **Then** every keyless provider listed there has an adapter with recorded-response contract tests
- [ ] **Given** no credentials and SearXNG configured, **When** each research tool is called, **Then** results come from keyless providers
- [ ] **Given** default config, **When** generated, **Then** per-class order equals the decision report

## Technical Notes

- Expected set (subject to the report): SearXNG, GitHub Search, arXiv, OpenAlex/Semantic Scholar, DeepWiki (MCP client).
- Contract tests use recorded fixtures; no network in tests.

## Dependencies

### Requires
- provider-port-and-registry
- tool-decision-report

### Enables
- web-baseline-selection
- cross-client-e2e

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| optional GitHub token present | used for higher rate limits; still keyless when absent |
