---
id: third-party-provider-selection
unit: research-installer
intent: researcher-agent
status: draft
priority: must
created: 2026-10-09T12:40:00Z
assigned_bolt: research-installer-setup
implemented: false
---

# Story: third-party-provider-selection

## User Story

**As a** developer installing Clodus
**I want** to choose which third-party and paid providers to connect, with their keys and budgets
**So that** only chosen tools are active and keys stay out of files

## Acceptance Criteria

- [ ] **Given** the provider registry, **When** setup lists providers, **Then** each shows class, keyless or paid, and benchmark summary from the decision report
- [ ] **Given** selected providers, **When** applied, **Then** config `research.providers` and per-class order contain exactly them plus keyless defaults; unselected stay disabled
- [ ] **Given** a paid provider selected, **When** a key is entered, **Then** it is stored in the OS keychain, or, if unavailable, the env variable name to set is printed; the key is never written to a file
- [ ] **Given** a paid provider selected, **When** budget limits are entered, **Then** they are written to config

## Technical Notes

- None

## Dependencies

### Requires
- config-and-credentials
- paid-provider-adapters

### Enables
- client-registration

## Edge Cases

- Covered by the acceptance criteria
