---
id: init-refuses-unselected-roles
unit: verifier-selection
intent: autonomous-publish-3bf017c1
status: complete
priority: must
created: 2026-12-16T09:00:00.000Z
assigned_bolt: verifier-selection-gate-3bf017c1
implemented: true
---

# Story: init-refuses-unselected-roles

Requirement: FR-10

## User Story

As the developer, I want `aidlc-gate init` to refuse a tdd-verified bolt whose verifier roles I did not select, so that
no bolt runs with roles chosen silently by the configuration or by an agent.

## Acceptance Criteria

- [ ] **AC-1**: `bolt.md` without `verification.roles` → `init` exits with the config error code. The message names
  `verification.roles` and says the developer selects the roles at bolt planning. No `verification/state.json` is
  written.
- [ ] **AC-2**: `verification.roles` present but `verification.roles_selected_by` absent, empty, or one of
  `coordinator`, `agent`, `worker`, `auto`, `default` (case-insensitive, trimmed) → refused the same way, the
  message names `verification.roles_selected_by`.
- [ ] **AC-3**: both keys valid → `init` succeeds. Empty selections, unregistered roles and missing required roles are
  refused as before.
- [ ] **AC-4**: `default_roles` is no longer used as a fallback anywhere in `init`.
- [ ] **AC-5**: `aidlc-run start` accepts a `bolt.md` with `verification.roles_selected_by`.
