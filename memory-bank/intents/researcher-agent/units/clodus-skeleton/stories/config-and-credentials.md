---
id: config-and-credentials
unit: clodus-skeleton
intent: researcher-agent
status: complete
priority: must
created: 2026-10-09T12:40:00.000Z
assigned_bolt: clodus-skeleton-foundation
implemented: true
---

# Story: config-and-credentials

## User Story

**As a** module author
**I want** typed configuration from `.clodus/config.yaml` and credentials resolved from env or OS keychain
**So that** providers are configured without secrets in files

## Acceptance Criteria

- [ ] **Given** `.clodus/config.yaml` with a module section, **When** the module requests its typed section, **Then** it receives decoded values with defaults applied and unknown keys rejected with the key path
- [ ] **Given** a credential reference `name`, **When** env variable `CLODUS_<NAME>` is set, **Then** its value is returned without consulting the keychain
- [ ] **Given** no env variable and a keychain entry for service `clodus`, account `name`, **When** resolved, **Then** the keychain value is returned
- [ ] **Given** a config file containing a literal value in a field typed as credential, **When** loaded, **Then** loading fails with an error naming the field

## Technical Notes

- Keychain via a cross-platform library chosen in plan stage; keychain access behind an interface for hermetic tests.

## Dependencies

### Requires
- go-module-scaffold

### Enables
- class-routing-and-fallback
- third-party-provider-selection

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| keychain unavailable (headless Linux) | resolution falls back to env only and reports `keychain-unavailable` in `--check` output |
