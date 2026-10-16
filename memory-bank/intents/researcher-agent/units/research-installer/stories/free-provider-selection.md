---
id: free-provider-selection
unit: research-installer
intent: researcher-agent
status: complete
priority: must
created: 2026-10-10T13:00:00.000Z
assigned_bolt: research-installer-setup
implemented: true
---

# Story: free-provider-selection

## User Story

**As a** developer installing Clodus
**I want** to choose which free public APIs to enable and to add optional free keys
**So that** only chosen providers are active and keys stay out of files

## Acceptance Criteria

- [ ] **Given** the provider registry, **When** setup lists providers, **Then** each shows class, keyless or free-key, published rate limit and benchmark summary from the decision report
- [ ] **Given** selected providers, **When** applied, **Then** config `research.providers` and per-class order contain exactly them plus self-hosted services; unselected stay disabled
- [ ] **Given** a free-key provider selected, **When** a key is entered, **Then** it is stored in the OS keychain, or, if unavailable, the env variable name to set is printed; the key is never written to a file; GitHub can reuse `gh auth token`
- [ ] **Given** selected providers, **When** applied, **Then** their default rate limits are written to config

## Technical Notes

- None

## Dependencies

### Requires
- config-and-credentials
- keyless-baseline-providers
- free-api-rate-limits

### Enables
- client-registration

## Edge Cases

- Covered by the acceptance criteria
