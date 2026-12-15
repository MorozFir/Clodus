---
id: third-party-notices-scope
unit: supply-chain
intent: harness-guards-6d7e2dab
status: complete
priority: must
created: 2026-11-06T15:43:38.000Z
assigned_bolt: supply-chain-notices-6d7e2dab
implemented: true
---

# Story: third-party-notices-scope

## User Story

**As a** a maintainer
**I want** ECC recorded before any text is adapted
**So that** license terms are met

## Acceptance Criteria

- [ ] **Given** `.claude/THIRD_PARTY_NOTICES.md`, **When** it is read, **Then** it lists ECC at commit `b38be6a7f6350964d59328b52f0624e1d1d552d1` with MIT terms and copyright line
- [ ] **Given** the file, **When** its scope is read, **Then** it covers the adoption program, not only the verification loop
- [ ] **Given** a `community` skill, **When** it is looked up, **Then** it is marked not adaptable until its upstream license is read

## Technical Notes

- Read the `LICENSE` at the pinned commit.

## Dependencies

### Requires
- none

### Enables
- mcp-dependency-review-skill
