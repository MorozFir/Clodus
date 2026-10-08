---
id: inception-construction-closure
unit: verification-docs
intent: verification-agents
status: complete
priority: must
created: 2026-10-08T17:54:15.000Z
assigned_bolt: verification-docs-design-sync
implemented: true
---

# Story: inception-construction-closure

## User Story

**As a** reader of the intent history
**I want** the inception log to close with a construction summary
**So that** the planned scope, the delivered scope, the review and the calibration results are visible in one place

## Acceptance Criteria

- [ ] **AC-1**: **Given** `inception-log.md`, **When** it is read, **Then** it ends with a section "Construction closure" that gives the date, the number of bolts (planned at inception and executed) and of stories
- [ ] **AC-2**: **Given** the same section, **When** it is read, **Then** it summarizes the final review of the intent (round 1: model override, candidates, triaged, confirmed by severity, refuted, the bolts that fixed the confirmed findings)
- [ ] **AC-3**: **Given** the same section, **When** it is read, **Then** it gives the calibration results of runs 1 and 2 per role (recall and precision on clean controls) against the thresholds and the human decision on the default bolt type
- [ ] **AC-4**: **Given** the same section, **When** it is read, **Then** it lists the follow-ups with a reference to `design.md` section 10
- [ ] **AC-5**: **Given** the checkpoints table and the frontmatter of `inception-log.md`, **When** they are read, **Then** CP3 and CP4 show the approval of the human review of 2026-10-05 and the log is marked complete

## Technical Notes

- Earlier sections of the log are not rewritten.

## Dependencies

### Requires
- design-construction-sync
- intent-status-closure

### Enables
- none

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| a figure differs between the report and the walkthrough | the dated report is the source |

## Out of Scope

- Changes to `docs/` and README files
