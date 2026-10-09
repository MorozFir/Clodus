---
id: web-baseline-selection
unit: research-installer
intent: researcher-agent
status: draft
priority: must
created: 2026-10-09T12:40:00Z
assigned_bolt: research-installer-setup
implemented: false
---

# Story: web-baseline-selection

## User Story

**As a** developer installing Clodus
**I want** to choose self-hosted SearXNG or no self-hosted web service during setup
**So that** web search works without paid keys when desired

## Acceptance Criteria

- [ ] **Given** setup with choice SearXNG, **When** applied, **Then** the SearXNG service is defined in `deploy/compose.yaml` (profile `searxng`) with JSON output enabled, started with docker compose, health-checked, and the web class routes to it first among keyless providers
- [ ] **Given** choice none, **When** applied, **Then** no service is started and SearXNG is disabled in config
- [ ] **Given** Docker is absent and SearXNG chosen, **When** applied, **Then** setup reports the missing prerequisite and leaves config unchanged
- [ ] **Given** an existing SearXNG URL, **When** entered instead of self-hosting, **Then** config points to it after a health check

## Technical Notes

- None

## Dependencies

### Requires
- install-script-bootstrap
- keyless-baseline-providers

### Enables
- client-registration

## Edge Cases

- Covered by the acceptance criteria
