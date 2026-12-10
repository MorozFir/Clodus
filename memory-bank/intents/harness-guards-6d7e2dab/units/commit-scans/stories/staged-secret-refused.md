---
id: staged-secret-refused
unit: commit-scans
intent: harness-guards-6d7e2dab
status: complete
priority: must
created: 2026-11-06T15:43:38.000Z
assigned_bolt: commit-scans-secrets-6d7e2dab
implemented: true
---

# Story: staged-secret-refused

## User Story

**As a** a developer
**I want** a secret refused before the commit exists
**So that** it never reaches history

## Acceptance Criteria

- [ ] **Given** an added line with a known secret shape, **When** `git commit` runs, **Then** the commit is refused with file, line and rule id
- [ ] **Given** the refusal output, **When** it is read, **Then** it holds no matched value
- [ ] **Given** the same shape in an unchanged line, **When** `git commit` runs, **Then** it is not reported
- [ ] **Given** a path in the allow-list file, **When** `git commit` runs, **Then** it is excluded

## Technical Notes

- `internal/research/secretsamples` goes into the allow-list.

## Dependencies

### Requires
- shared-secret-rules

### Enables
- gitleaks-optional
- invisible-unicode-refused
- personal-path-refused
