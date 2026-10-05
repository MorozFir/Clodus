---
id: fingerprint-and-dedup
unit: verification-gates
intent: verification-agents
status: complete
priority: must
created: 2026-10-05T13:50:00.000Z
assigned_bolt: verification-gates-ledger
implemented: true
---

# Story: fingerprint-and-dedup

## User Story

**As a** orchestrating construction session
**I want** stable fingerprints, groups and deduplication of findings across roles and rounds
**So that** the same defect is tracked as one record across edits and reporters

## Acceptance Criteria

- [ ] **Given** a finding, **When** it is fingerprinted, **Then** `fingerprint = sha256(category|file|symbol|normalized_snippet)`, `id = f-<first 12 hex>`, `group = sha256(file|symbol|normalized_snippet)[:12]`
- [ ] **Given** the same finding with shifted line numbers, **When** it is fingerprinted again, **Then** the fingerprint is unchanged (property test)
- [ ] **Given** two roles reporting the same fingerprint in one round, **When** they are deduplicated, **Then** one record remains with both roles in `reporters` and the maximum severity and confidence
- [ ] **Given** a finding seen in round 1 and again in round 2, **When** baseline states are computed, **Then** round 2 marks it `unchanged`; a round-1 fingerprint not reported in round 2 is `absent`; same group with different category is `updated`

## Technical Notes

- Design 8.2; baseline states SARIF-compatible (design 8.4).

## Dependencies

### Requires
- findings-schema-validation

### Enables
- ledger-state-machine

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Two different defects on the same line with the same category | distinct snippets produce distinct fingerprints; identical snippets merge (documented limitation) |
| Snippet differs only in whitespace | same fingerprint |
| File renamed between rounds | new fingerprint; old one `absent` (documented) |

## Out of Scope

- Cross-bolt deduplication
