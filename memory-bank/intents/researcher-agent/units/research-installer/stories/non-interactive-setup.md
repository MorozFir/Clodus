---
id: non-interactive-setup
unit: research-installer
intent: researcher-agent
status: complete
priority: must
created: 2026-10-09T12:40:00.000Z
assigned_bolt: research-installer-setup
implemented: true
---

# Story: non-interactive-setup

## User Story

**As a** CI or a team lead
**I want** setup driven by flags or an answers file, rerunnable, with `--check`
**So that** installations are reproducible across machines

## Acceptance Criteria

- [ ] **Given** an answers file equal to an interactive session's choices, **When** `clodus setup --answers file --yes` runs, **Then** resulting config and client registrations are identical
- [ ] **Given** a completed setup, **When** rerun with the same choices, **Then** no file changes
- [ ] **Given** a rerun with a provider removed, **When** applied, **Then** it is disabled in config and its keychain entry is kept unless `--purge-credentials`
- [ ] **Given** `clodus setup --check --json`, **When** run, **Then** it reports per component (binary, each self-hosted service, each provider credential, each client registration) status ok/missing/error

## Technical Notes

- None

## Dependencies

### Requires
- client-registration

### Enables
- None

## Edge Cases

- Covered by the acceptance criteria
