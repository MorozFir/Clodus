---
id: self-hosted-services-selection
unit: research-installer
intent: researcher-agent
status: complete
priority: must
created: 2026-10-10T13:00:00.000Z
assigned_bolt: research-installer-setup
implemented: true
---

# Story: self-hosted-services-selection

## User Story

**As a** developer installing Clodus
**I want** to choose whether to run self-hosted SearXNG (the only self-hosted service in the first release)
**So that** search and page extraction work locally without paid services

## Acceptance Criteria

- [ ] **Given** selected services, **When** applied, **Then** each is defined in `deploy/compose.yaml` under its own profile, started with docker compose, health-checked, and its class or the fetch backend routes to it
- [ ] **Given** no service selected, **When** applied, **Then** nothing is started and the corresponding config entries stay disabled
- [ ] **Given** Docker is absent and a service is chosen, **When** applied, **Then** setup reports the missing prerequisite and leaves config unchanged
- [ ] **Given** an existing instance URL, **When** entered instead of self-hosting, **Then** config points to it after a health check

## Technical Notes

- SearXNG with JSON output enabled (mounted settings.yml), loopback bind. Crawl4AI and Firecrawl are not offered in the first release (decision report 2026-10-11).

## Dependencies

### Requires
- install-script-bootstrap
- keyless-baseline-providers
- self-hosted-extraction-backends

### Enables
- client-registration

## Edge Cases

- Covered by the acceptance criteria
