---
id: stage-artifact-templates
unit: verified-bolt-type
intent: verification-agents
status: in-progress
priority: must
created: 2026-10-05T13:50:00Z
assigned_bolt: verified-bolt-type-definition
implemented: false
---

# Story: stage-artifact-templates

## User Story

**As a** orchestrator and roles producing stage artifacts
**I want** templates `vc-01-plan`, `vc-02-test-plan`, `vc-03-implementation-notes`, `vc-04-verification-report`
**So that** artifacts are consistent and machine blocks are parsable by the gates

## Acceptance Criteria

- [ ] **Given** `vc-01-plan-template.md`, **When** it is read, **Then** it has frontmatter (`stage: plan`, `bolt`, `created`) and sections for criteria with refs `<story>#AC-n`/`#EC-n`, scope globs, `stub_files`, planned traceability, properties, security surface, loop overrides
- [ ] **Given** `vc-02-test-plan-template.md`, **When** it is read, **Then** it contains the fenced `yaml aidlc-traceability` block exactly as specified in design 4.5 (criteria -> test ids or manual reason, properties, extensions finding id -> test ids)
- [ ] **Given** `vc-03-implementation-notes-template.md`, **When** it is read, **Then** it lists files changed, decisions, deviations and contains no code (upstream walkthrough rule)
- [ ] **Given** `vc-04-verification-report-template.md`, **When** it is read, **Then** it has rounds table, gate results, findings by status, lock epochs and amendments, residual risks, manual criteria, CP-C options

## Technical Notes

- Location: `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt/`.

## Dependencies

### Requires
- bolt-type-stages-and-checkpoints

### Enables
- red-gate-failure-classification (format contract)
- loop-e2e-scenarios

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Story without edge cases | no `EC` refs; plan states `none` |
| More than 50 criteria | traceability block still a flat map; no pagination |

## Out of Scope

- Rendering reports automatically (gate `render` covers the ledger only)
