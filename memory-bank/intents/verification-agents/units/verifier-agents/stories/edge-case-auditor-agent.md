---
id: edge-case-auditor-agent
unit: verifier-agents
intent: verification-agents
status: complete
priority: must
created: 2026-10-05T13:50:00.000Z
assigned_bolt: verifier-agents-functional-edge
implemented: true
---

# Story: edge-case-auditor-agent

## User Story

**As a** bolt owner
**I want** a read-only `aidlc-edge-case-auditor` that finds bugs and unhandled logic cases in changed code
**So that** boundary, error-path and silent-failure defects are found and turned into failing tests

## Acceptance Criteria

- [ ] **Given** the definition, **When** its frontmatter is parsed, **Then** `name: aidlc-edge-case-auditor`, tools as security, `model: opus`, `maxTurns: 60`, skills protocol + findings format + `aidlc-edge-case-taxonomy`
- [ ] **Given** the method section, **When** it is reviewed against design 5.5, **Then** it enumerates paths including implicit branches, boundary classes, call-site contracts, silent failures with hidden error types, deletion check and error-wrapping rules of the coding standards
- [ ] **Given** a finding of severity >= medium, **When** it is produced, **Then** it has a concrete `trigger`, `impact`, guard snippet and a repro sketch
- [ ] **Given** a fixture with an unchecked empty input, **When** the role is run, **Then** a schema-valid finding with a failing test sketch is produced

## Technical Notes

- Adapted from MIT BMAD edge-case-hunter, Apache-2.0 silent-failure-hunter and code-review false-positive list.

## Dependencies

### Requires
- findings-format-skill
- verifier-common-protocol
- third-party-notices

### Enables
- seeded-defect-corpus
- verifier-roles-reference

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Linter would catch the issue | not reported (do-not-report list) |
| Behavior explicitly allowed by the story | not reported; cite the story |

## Out of Scope

- Performance tuning findings
