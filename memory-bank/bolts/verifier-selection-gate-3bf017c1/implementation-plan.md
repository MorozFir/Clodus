---
stage: plan
bolt: verifier-selection-gate-3bf017c1
created: 2026-12-16T09:42:42Z
---

## Implementation Plan: verifier-selection

### Objective
`aidlc-gate init` accepts only a verifier selection made and named by the developer in `bolt.md`, and records the
selector in the loop state.

### Deliverables
- `gate/verifiers/registry.ts`: `selectRoles` without the `default_roles` fallback; validation of
  `roles_selected_by` (non-empty string; `coordinator`, `agent`, `worker`, `auto`, `default` refused after trim,
  case-insensitive).
- `gate/tests/config.ts`: `roles_selected_by` accepted by `normalizeOverride`; `resolveEffectiveConfig` requires the
  selection; the snapshot keeps the selector in `config.verifiers.roles_selected_by`; snapshots without it stay valid.
- `run/profile.ts`: loads the config without requiring a selection (it needs only the profile commands, also for bolt
  types that never run `init`); roles that are present are still validated.
- `gate/loop/commands-lifecycle.ts`: `status` prints `(selected by <name>)`.
- `schema/loop-state.schema.json`: documents the new field.
- Fixtures that run `init`: explicit `verification.roles` and `verification.roles_selected_by`.

### Dependencies
- publish-merge-command-3bf017c1: integrated (overlapping owned paths).

### Technical Approach
The selector is stored next to the roles inside the configuration snapshot, so no new top-level state key is needed.
Targeted tests only (`src/gate/**` and changed fixtures), typecheck, lint and prettier on changed files.

### Acceptance Criteria
- [ ] init-refuses-unselected-roles AC-1 to AC-5
- [ ] selection-recorded-in-state AC-1 to AC-3
