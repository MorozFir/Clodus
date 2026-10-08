---
id: findings-format-skill
unit: verifier-agents
intent: verification-agents
status: complete
priority: must
created: 2026-10-05T13:50:00Z
assigned_bolt: verifier-agents-shared-contract
implemented: true
---

# Story: findings-format-skill

## User Story

**As a** verifier or refuter role
**I want** a skill `aidlc-findings-format` that explains `aidlc-findings/v1` and `aidlc-verdict/v1` with annotated examples
**So that** every role writes outputs that pass validation on the first attempt

## Acceptance Criteria

- [ ] **Given** `.claude/skills/aidlc-findings-format/SKILL.md`, **When** it is read, **Then** it has `name`, a third-person `description`, is under 500 lines and links `references/findings-schema.md`, `references/verdict-schema.md` and `references/examples.md`
- [ ] **Given** the references, **When** they are compared with design 8.1 and 5.6, **Then** every field, enum and validation rule matches, including role-specific requirements (CWE + attack for security, `ac_verdicts` for functional, repro for severity >= medium)
- [ ] **Given** `references/examples.md`, **When** each example is validated against the schema files once they exist, **Then** all `report` examples are valid; one deliberately invalid example is labeled as such
- [ ] **Given** severity and confidence rubrics, **When** they are read, **Then** they define critical/high/medium/low/info and confidence bands 0.9-1.0, 0.8-0.9, 0.7-0.8, below 0.7 as in design 5.3

## Technical Notes

- The skill is preloaded by verifier roles via `skills:` frontmatter (design 5.2).

## Dependencies

### Requires
- None

### Enables
- security-verifier-agent
- functional-verifier-agent
- edge-case-auditor-agent
- finding-refuter-agent

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Schema evolves (v2) | skill states the schema id; roles write the id from the skill |
| Example contains real secrets-like strings | use obviously fake placeholders |

## Out of Scope

- Validator code (verification-gates)
