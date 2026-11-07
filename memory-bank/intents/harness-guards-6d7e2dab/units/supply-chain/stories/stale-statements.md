---
id: stale-statements
unit: supply-chain
intent: harness-guards-6d7e2dab
status: complete
priority: should
created: 2026-11-06T15:43:38.000Z
assigned_bolt: supply-chain-notices-6d7e2dab
implemented: true
---

# Story: stale-statements

## User Story

**As a** a reader
**I want** documents that match the repository
**So that** I am not misled

## Acceptance Criteria

- [ ] **Given** `docs/en/verification/configuration.md`, its `docs/ru` mirror and `memory-bank/verification.yaml`, **When** they are read, **Then** none says that `go.mod` is missing
- [ ] **Given** `memory-bank/standards/`, **When** it is read, **Then** CI and mockery are stated as planned, not as existing

## Technical Notes

- none

## Dependencies

### Requires
- none

### Enables
- none
