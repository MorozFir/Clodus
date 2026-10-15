---
id: report-persistence
unit: research-report
intent: researcher-agent
status: complete
priority: must
created: 2026-10-09T12:40:00.000Z
assigned_bolt: research-report-contract
implemented: true
---

# Story: report-persistence

## User Story

**As a** developer
**I want** a verified report saved to `memory-bank/research/<slug>.md` on request
**So that** research results are kept with the project

## Acceptance Criteria

- [ ] **Given** a verified report and save requested, **When** saved, **Then** the file is written with frontmatter (question, created, providers, cost) and the Markdown body
- [ ] **Given** an existing file with the same slug, **When** saved, **Then** a suffix is added unless overwrite is requested
- [ ] **Given** a saved file, **When** validated, **Then** it passes the same validation as the JSON report

## Technical Notes

- Write tool: not registered with `--read-only`.

## Dependencies

### Requires
- report-schema-and-validation

### Enables
- None

## Edge Cases

- Covered by the acceptance criteria
