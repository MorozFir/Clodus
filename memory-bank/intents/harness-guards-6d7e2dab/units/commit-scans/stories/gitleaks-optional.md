---
id: gitleaks-optional
unit: commit-scans
intent: harness-guards-6d7e2dab
status: complete
priority: should
created: 2026-11-06T15:43:38.000Z
assigned_bolt: commit-scans-secrets-6d7e2dab
implemented: true
---

# Story: gitleaks-optional

## User Story

**As a** a developer
**I want** `gitleaks` used when installed
**So that** coverage grows without a hard dependency

## Acceptance Criteria

- [ ] **Given** the pinned version on `PATH`, **When** `git commit` runs, **Then** `gitleaks` runs on the staged diff and a finding refuses the commit
- [ ] **Given** no `gitleaks` or another version, **When** `git commit` runs, **Then** one notice is printed and the own rules still decide

## Technical Notes

- none

## Dependencies

### Requires
- staged-secret-refused

### Enables
- none
