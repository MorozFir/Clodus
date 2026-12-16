---
id: selection-recorded-in-state
unit: verifier-selection
intent: autonomous-publish-3bf017c1
status: complete
priority: must
created: 2026-12-16T09:00:00.000Z
assigned_bolt: verifier-selection-gate-3bf017c1
implemented: true
---

# Story: selection-recorded-in-state

Requirement: FR-10

## User Story

As the developer, I want the snapshot of a bolt to record who selected its verifiers, so that the report shows that
the selection was mine.

## Acceptance Criteria

- [ ] **AC-1**: `verification/state.json` written by `init` carries `roles_selected_by` with the value of `bolt.md`;
  the loop-state schema accepts it.
- [ ] **AC-2**: `aidlc-gate status` prints the selector next to the verifier list
  (`verifiers: security, functional (selected by <name>)`).
- [ ] **AC-3**: a snapshot written before this change, without the field, is still read; `status` prints the roles
  without the selector.
