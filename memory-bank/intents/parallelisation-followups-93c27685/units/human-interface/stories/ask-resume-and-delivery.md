---
id: ask-resume-and-delivery
unit: human-interface
intent: parallelisation-followups-93c27685
status: complete
priority: must
created: 2026-10-30T15:00:00.000Z
assigned_bolt: human-interface-question-path-93c27685
implemented: true
---

# Story: ask-resume-and-delivery

## User Story

**As a** worker asking a question through Orca
**I want** a resumed ask to reuse the stored timeout and retry key, and answers to be deliverable
**So that** no question is lost or repeated

## Acceptance Criteria

- [ ] **Given** a died Orca ask, **When** it is resumed, **Then** it is re-issued with the stored timeout and accepted by Orca with the stored retry key (reply shape recorded in the fake)
- [ ] **Given** an answer to an escalation row or a free-text message, **When** it is delivered, **Then** it reaches the worker terminal or is reported as not deliverable with the reason; `--redeliver` does not repeat replies
- [ ] **Given** an idle asker, **When** the reply is sent, **Then** it is not recorded as delivered

## Technical Notes

- FR-4; human-interface-questions f-29f74920f98b ... f-edecbaeb2f26.

## Dependencies

### Requires
- none

### Enables
- none
