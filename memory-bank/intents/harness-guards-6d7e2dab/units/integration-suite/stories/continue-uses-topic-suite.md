---
id: continue-uses-topic-suite
unit: integration-suite
intent: harness-guards-6d7e2dab
status: draft
priority: must
created: 2026-11-06T18:57:22Z
assigned_bolt: integration-suite-hardening-6d7e2dab
implemented: false
---

# Story: continue-uses-topic-suite

## User Story

**As a** a developer
**I want** `--continue` using the suite of the topic branch
**So that** a bolt cannot choose the commands that check it

## Acceptance Criteria

- [ ] **Given** a bolt that changes `suite.commands`, **When** `aidlc-git integrate --continue` runs, **Then** the commands of the topic branch before the merge are used

## Technical Notes

- Finding f-a786e539796b. Check the plain `integrate` path for the same behavior.

## Dependencies

### Requires
- none

### Enables
- none
