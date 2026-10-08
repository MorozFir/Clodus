---
id: findings-schema-validation
unit: verification-gates
intent: verification-agents
status: complete
priority: must
created: 2026-10-05T13:50:00.000Z
assigned_bolt: verification-gates-ledger
implemented: true
---

# Story: findings-schema-validation

## User Story

**As a** orchestrating construction session
**I want** every verifier report and refuter verdict validated against `aidlc-findings/v1` and `aidlc-verdict/v1`
**So that** malformed or evidence-free outputs never enter the ledger

## Acceptance Criteria

- [ ] **Given** a valid security report, **When** it is validated, **Then** it passes; the normalized object has whitespace-normalized snippet and severity/confidence in range
- [ ] **Given** a security finding without a `CWE-<n>` rule or without `attack`, **When** it is validated, **Then** validation fails with a JSON-pointer path to the field
- [ ] **Given** a functional report missing an `ac_verdicts` entry for one criterion of the bolt, **When** it is validated, **Then** validation fails naming the missing criterion
- [ ] **Given** a functional or edge-case finding of severity >= medium without `repro`, **When** it is validated, **Then** validation fails
- [ ] **Given** a finding whose snippet does not occur at the cited lines of the reviewed tree, **When** it is validated, **Then** the finding is kept with `evidence_mismatch: true` and confidence capped at 0.5
- [ ] **Given** the JSON Schema files in `src/schema/`, **When** fixtures are validated by both the schema and the TS validator, **Then** both agree on every fixture

## Technical Notes

- Schemas: design 8.1 and 5.6. Hand-written validators (no `ajv`, design D6); JSON Schema files are published for consumers.
- Library API only (`src/gate/ledger/validate.ts`); CLI wiring belongs to loop-control.

## Dependencies

### Requires
- shared-cli-primitives

### Enables
- fingerprint-and-dedup
- triage-vote-tally
- verifier-output-stop-hook
- findings-format-skill

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| File cited outside the repository or absolute path | validation fails (path must be repository-relative) |
| Line range beyond end of file | validation fails |
| Unknown extra fields | ignored and dropped from the normalized object (forward compatibility) |
| Empty findings list with full coverage | valid |
| Non-JSON output | parse error reported with byte offset |

## Out of Scope

- Judging finding correctness
