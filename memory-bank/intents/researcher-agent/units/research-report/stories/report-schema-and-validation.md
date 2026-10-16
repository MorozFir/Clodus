---
id: report-schema-and-validation
unit: research-report
intent: researcher-agent
status: complete
priority: must
created: 2026-10-09T12:40:00.000Z
assigned_bolt: research-report-contract
implemented: true
---

# Story: report-schema-and-validation

## User Story

**As a** caller of the researcher agent
**I want** a schema-defined report and a validator
**So that** reports have a predictable structure and every claim is cited

## Acceptance Criteria

- [ ] **Given** the report JSON Schema, **When** inspected, **Then** it defines question, short answer, findings (claim, citations, confidence low/medium/high), gaps, contradictions, providers used and estimated cost
- [ ] **Given** a report with a finding without citations, **When** `research_validate_report` or `clodus research validate` runs, **Then** validation fails naming the finding
- [ ] **Given** a citation, **When** validated, **Then** it is either an external citation (URL, retrieved_at, quote) or an internal one (`path:line`, quote)
- [ ] **Given** a valid report, **When** rendered to Markdown, **Then** a deterministic layout is produced and parsing it back yields the same JSON

## Technical Notes

- None

## Dependencies

### Requires
- None

### Enables
- citation-verification
- report-persistence
- canonical-agent-definition

## Edge Cases

- Covered by the acceptance criteria
