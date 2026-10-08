---
id: test-author-agent
unit: verifier-agents
intent: verification-agents
status: complete
priority: must
created: 2026-10-05T13:50:00.000Z
assigned_bolt: verifier-agents-workers
implemented: true
---

# Story: test-author-agent

## User Story

**As a** orchestrating construction session
**I want** an `aidlc-test-author` role that writes tests from criteria (stage 2) and failing repro tests from findings (fix loop)
**So that** the oracle comes from the specification, not from the implementation

## Acceptance Criteria

- [ ] **Given** the definition, **When** its frontmatter is parsed, **Then** `name: aidlc-test-author`, tools `Read, Grep, Glob, Edit, Write, Bash`, `model: opus`, `maxTurns: 80`
- [ ] **Given** the prompt, **When** it is reviewed against design 5.7, **Then** it requires assertions derived from criteria and findings, table-driven and property tests per standards, stubs only in `stub_files` returning zero values or the sentinel error, and updates of the traceability block of `vc-02-test-plan.md`
- [ ] **Given** fix-loop input with two load-bearing findings, **When** the role is run on a fixture, **Then** each finding gets at least one linked failing test and the extension section lists `finding -> tests`
- [ ] **Given** the prompt, **When** it is reviewed, **Then** it states that a passing repro is reported as `not-reproduced`, never forced to fail

## Technical Notes

- Executable by the orchestrator only in phases `test-authoring` and `extending-tests` (hook-enforced).

## Dependencies

### Requires
- verifier-common-protocol

### Enables
- bolt-type-stages-and-checkpoints
- seeded-defect-corpus

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Criterion not automatable | marked `manual` with reason in the test plan |
| Required interface does not exist yet | creates a stub in `stub_files` only |

## Out of Scope

- Implementing behavior
