---
id: intent-status-closure
unit: verification-docs
intent: verification-agents
status: complete
priority: must
created: 2026-10-08T17:54:15.000Z
assigned_bolt: verification-docs-design-sync
implemented: true
---

# Story: intent-status-closure

## User Story

**As a** bolt owner closing the intent
**I want** the status of every bolt, story, unit and the intent to agree, and every bolt to cite the review that
covered it
**So that** the memory bank shows the intent as complete and the review record is traceable

## Acceptance Criteria

- [ ] **AC-1**: **Given** all bolts of the intent are `complete`, **When** `node .specsmd/aidlc/scripts/status-integrity.cjs` runs, **Then** it reports 0 inconsistencies, every story is `complete`, every unit is `complete` and `requirements.md` has `status: complete`
- [ ] **AC-2**: **Given** `node .specsmd/aidlc/scripts/artifact-validator.cjs`, **When** it runs, **Then** it reports 0 issues
- [ ] **AC-3**: **Given** every `memory-bank/bolts/*/bolt.md` of the intent, **When** its success criteria are read, **Then** "Code reviewed" is ticked and cites the final review of the intent, round 1 (verifier roles with a `sonnet` override, 12 confirmed findings fixed in `verifier-agents-calibration` and `verification-gates-review-fixes`)
- [ ] **AC-4**: **Given** the status tables of the unit briefs, `story-index.md` and `units.md`, **When** they are read, **Then** they list every story and bolt of construction, replanned ones included, with status complete
- [ ] **AC-5**: **Given** `memory-bank/maintenance-log.md`, **When** it is read, **Then** it lists every status change of this bolt with old and new value and reason

## Technical Notes

- `bolt-complete.cjs` is the only writer of story, unit and intent completion statuses (design 9.1); this story aligns
  the remaining status fields and tables and logs the result.

## Dependencies

### Requires
- design-construction-sync

### Enables
- inception-construction-closure

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| a bolt already ticks "Code reviewed" | kept; the review record is added |
| the bolt of this story is still in progress | the intent status is set by `bolt-complete.cjs` of this bolt; status-integrity is run after it |

## Out of Scope

- Bolt bodies other than status and success-criteria fields
