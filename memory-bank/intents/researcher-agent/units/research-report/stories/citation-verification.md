---
id: citation-verification
unit: research-report
intent: researcher-agent
status: complete
priority: must
created: 2026-10-09T12:40:00.000Z
assigned_bolt: research-report-contract
implemented: true
---

# Story: citation-verification

## User Story

**As a** caller of the researcher agent
**I want** every external citation checked against the session fetch log and every internal citation against the file
**So that** no fabricated or misquoted sources are returned

## Acceptance Criteria

- [ ] **Given** an external citation whose URL is not in the session fetch log, **When** verified, **Then** it fails with `not-fetched`
- [ ] **Given** a fetched URL whose text does not contain the quote after whitespace and case normalization, **When** verified, **Then** it fails with `quote-not-found`
- [ ] **Given** an internal citation `path:line`, **When** verified, **Then** the quote must occur in the file within ±3 lines of `line`
- [ ] **Given** `--fix`, **When** verification fails for some citations, **Then** they are removed and findings left without citations are marked `unverified`

## Technical Notes

- None

## Dependencies

### Requires
- report-schema-and-validation
- page-fetch-and-fetch-log

### Enables
- cross-client-e2e

## Edge Cases

- Covered by the acceptance criteria
