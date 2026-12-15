---
id: dependency-audit-target
unit: supply-chain
intent: harness-guards-6d7e2dab
status: complete
priority: should
created: 2026-11-06T15:43:38.000Z
assigned_bolt: supply-chain-audit-6d7e2dab
implemented: true
---

# Story: dependency-audit-target

## User Story

**As a** a developer
**I want** one command that audits dependencies
**So that** known vulnerabilities are visible

## Acceptance Criteria

- [ ] **Given** `make audit`, **When** it runs, **Then** a pinned `govulncheck` covers both Go modules and `npm audit` covers the workspace
- [ ] **Given** a finding, **When** `make audit` runs, **Then** it exits non-zero and prints the advisory id
- [ ] **Given** the suite of `integration-suite`, **When** it runs, **Then** `make audit` is not part of it

## Technical Notes

- none

## Dependencies

### Requires
- none

### Enables
- none
