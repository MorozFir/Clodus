---
id: compose-digest-pin
unit: supply-chain
intent: harness-guards-6d7e2dab
status: complete
priority: should
created: 2026-11-06T15:43:38.000Z
assigned_bolt: supply-chain-audit-6d7e2dab
implemented: true
---

# Story: compose-digest-pin

## User Story

**As a** a developer
**I want** the SearXNG image pinned by digest
**So that** a tag cannot silently change

## Acceptance Criteria

- [ ] **Given** `deploy/compose.yaml`, **When** it is read, **Then** the image reference carries `@sha256:`
- [ ] **Given** the pinned image, **When** the compose file is validated, **Then** it parses and the digest belongs to the tag `2026.10.15-b00212a83`

## Technical Notes

- none

## Dependencies

### Requires
- none

### Enables
- none
