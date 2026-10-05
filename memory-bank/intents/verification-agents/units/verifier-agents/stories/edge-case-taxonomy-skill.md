---
id: edge-case-taxonomy-skill
unit: verifier-agents
intent: verification-agents
status: complete
priority: must
created: 2026-10-05T13:50:00.000Z
assigned_bolt: verifier-agents-functional-edge
implemented: true
---

# Story: edge-case-taxonomy-skill

## User Story

**As a** edge-case auditor role
**I want** a skill `aidlc-edge-case-taxonomy` with boundary classes, silent-failure patterns, property templates and a do-not-report list
**So that** audits are systematic and repeatable

## Acceptance Criteria

- [ ] **Given** the skill, **When** it is read, **Then** it lists boundary classes of design 5.5 each with Go and TS examples
- [ ] **Given** property templates, **When** they are read, **Then** round-trip, idempotence, invariant, monotonicity and bounds templates in "For any ..., ... SHALL ..." form are given
- [ ] **Given** the do-not-report list, **When** it is read, **Then** it includes linter/typechecker issues, pre-existing issues, intentional behavior changes, pedantic nitpicks

## Technical Notes

- Research R3 §3.3.

## Dependencies

### Requires
- verifier-common-protocol

### Enables
- edge-case-auditor-agent

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Language not Go/TS | taxonomy is language-neutral; examples marked per language |
| Overlap with security checklist | cross-reference instead of duplicate |

## Out of Scope

- Fuzzing harnesses
