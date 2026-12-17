---
id: question-events-end-to-end
unit: process-metrics
intent: parallelisation-followups-93c27685
status: complete
priority: should
created: 2026-10-30T15:00:00.000Z
assigned_bolt: process-metrics-questions-93c27685
implemented: true
---

# Story: question-events-end-to-end

## User Story

**As a** analyst reading the intent report
**I want** questions asked through `aidlc-run ask`/`inbox`/`answer` to appear as question latency
**So that** latency is measured instead of missing

## Acceptance Criteria

- [ ] **Given** a question asked, shown and answered through `aidlc-run`, **When** `aidlc-metrics intent` runs, **Then** the report shows its latency (end-to-end test from ask to report)
- [ ] **Given** the writer emits `shown` and `answered` lines, **When** the reader parses them, **Then** the reader and writer agree on the record shape (one schema)

## Technical Notes

- FR-10; the writer lives in `src/run/questions/`.

## Dependencies

### Requires
- none

### Enables
- none
