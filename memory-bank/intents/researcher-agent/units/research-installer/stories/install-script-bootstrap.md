---
id: install-script-bootstrap
unit: research-installer
intent: researcher-agent
status: complete
priority: must
created: 2026-10-09T12:40:00.000Z
assigned_bolt: research-installer-setup
implemented: true
---

# Story: install-script-bootstrap

## User Story

**As a** developer installing Clodus
**I want** `scripts/install.sh` that installs the `clodus` binary and starts `clodus setup`
**So that** one command brings the toolkit to a working state

## Acceptance Criteria

- [ ] **Given** Linux or macOS with Go installed, **When** `scripts/install.sh` runs, **Then** it builds and installs `clodus` into a documented bin directory and runs `clodus setup` passing through its arguments
- [ ] **Given** a release binary is available for the platform, **When** `--from-release` is used, **Then** the binary is downloaded and its checksum verified before installation
- [ ] **Given** a missing prerequisite, **When** the script runs, **Then** it stops with a message naming the prerequisite and exit code non-zero

## Technical Notes

- POSIX sh; no logic beyond bootstrap - all choices live in `clodus setup`.

## Dependencies

### Requires
- go-module-scaffold

### Enables
- self-hosted-services-selection

## Edge Cases

- Covered by the acceptance criteria
