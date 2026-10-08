---
id: project-verification-config
unit: verified-bolt-type
intent: verification-agents
status: complete
priority: must
created: 2026-10-05T13:50:00.000Z
assigned_bolt: verified-bolt-type-wiring
implemented: true
---

# Story: project-verification-config

## User Story

**As a** bolt owner
**I want** `memory-bank/verification.yaml` with `go` and `ts` profiles, thresholds, loop limits and exclusions
**So that** gates run the right commands for this repository's stack

## Acceptance Criteria

- [ ] **Given** the file, **When** it is validated by `aidlc-gate`, **Then** it passes `aidlc-verification/v1` validation
- [ ] **Given** the `ts` profile, **When** red/green run on the E2E fixture, **Then** commands execute and reports are parsed
- [ ] **Given** the `go` profile, **When** it is read, **Then** commands follow `standards/coding-standards.md` (`go test -json -race`, `golangci-lint run`)
- [ ] **Given** loop limits, **When** they are read, **Then** defaults equal design 4.15 unless open questions Q1-Q5 were answered otherwise (answers recorded in a comment)

## Technical Notes

- Design 4.15.

## Dependencies

### Requires
- verification-config-profiles

### Enables
- loop-e2e-scenarios

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| No Go module yet in the repository | `go` profile present but not detected; `default_profile: ts` |
| Mutation tool not installed | `mutation.mode: advisory` with `mutation: null` commands |

## Out of Scope

- Profiles for other languages
