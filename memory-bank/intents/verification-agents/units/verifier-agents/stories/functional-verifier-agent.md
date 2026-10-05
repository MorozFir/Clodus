---
id: functional-verifier-agent
unit: verifier-agents
intent: verification-agents
status: complete
priority: must
created: 2026-10-05T13:50:00.000Z
assigned_bolt: verifier-agents-functional-edge
implemented: true
---

# Story: functional-verifier-agent

## User Story

**As a** bolt owner
**I want** a read-only `aidlc-functional-verifier` that checks conformance to acceptance criteria and standards and the quality of the test oracle
**So that** the code does what the stories say, and tests actually prove it

## Acceptance Criteria

- [ ] **Given** the definition, **When** its frontmatter is parsed, **Then** `name: aidlc-functional-verifier`, tools as security, `model: opus`, `maxTurns: 60`, skills protocol + findings format
- [ ] **Given** the method section, **When** it is reviewed against design 5.4, **Then** it performs mechanical traceability first, per-criterion verdicts, defensible readings -> `needs_decision`, oracle quality checks, quoted standards rules, scope creep, special-casing/tamper signals, and reads `vc-03-implementation-notes.md` only after tracing
- [ ] **Given** a fixture with one unmet criterion, **When** the role is run, **Then** `ac_verdicts` marks it `not_compliant` with evidence and a finding `ac-not-met` with repro sketch
- [ ] **Given** a fixture with a tautological test, **When** the role is run, **Then** a `weak-assertion` finding is reported

## Technical Notes

- Adapted from MIT PR-Agent ticket compliance, BMAD intent alignment/verification gap, spec-kit analyze; hidden holdout tests disabled unless Q4 answered otherwise.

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
| Criterion marked `manual` in the test plan | verdict `needs_human_verification`, no finding |
| Ambiguous criterion with two readings | `needs_decision: true` finding, no guess |
| Standards rule cannot be quoted | finding not reported as standards violation |

## Out of Scope

- Writing tests (test author)
