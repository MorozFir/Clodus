---
id: security-checklist-skill
unit: verifier-agents
intent: verification-agents
status: complete
priority: must
created: 2026-10-05T13:50:00.000Z
assigned_bolt: verifier-agents-security
implemented: true
---

# Story: security-checklist-skill

## User Story

**As a** security verifier role
**I want** a skill `aidlc-security-checklist` with the checklist, exclusions, precedents and project categories
**So that** security knowledge loads only when needed and is tunable per project

## Acceptance Criteria

- [ ] **Given** the skill, **When** it is read, **Then** `SKILL.md` links `references/checklist.md`, `references/exclusions.md`, `references/precedents.md`, `references/high-miss-patterns.md`
- [ ] **Given** `exclusions.md`, **When** it is read, **Then** it adapts the MIT hard-exclusion list without the AI-prompt exclusion and marks which exclusions are mirrored as regex in `memory-bank/verification.yaml`
- [ ] **Given** `precedents.md`, **When** it is read, **Then** it explains how confirmed false positives are appended (date, finding id, reason)
- [ ] **Given** the checklist, **When** it is read, **Then** it maps each category to CWE ids and to Clodus standards (`system-architecture.md` security patterns: path sandbox, redaction, provider policy, read-only mode, audit log)

## Technical Notes

- Design 5.3; research R3 §3.1.

## Dependencies

### Requires
- verifier-common-protocol

### Enables
- security-verifier-agent

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Checklist exceeds skill size guidance | split into more reference files |
| Precedent contradicts an exclusion | precedent is project-specific and wins; noted in file |

## Out of Scope

- Threat model per intent (future)
