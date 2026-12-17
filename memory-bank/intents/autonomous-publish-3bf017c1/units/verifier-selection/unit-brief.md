---
unit: verifier-selection
intent: autonomous-publish-3bf017c1
phase: inception
status: complete
unit_type: cli
default_bolt_type: tdd-verified-construction-bolt
created: 2026-12-16T09:00:00.000Z
updated: 2026-12-16T09:00:00.000Z
---

# Unit Brief: verifier-selection

## Purpose

Tool-level enforcement point of FR-10: `aidlc-gate init` accepts only a verifier selection that the developer made and
named in `bolt.md`.

## Scope

- `integrations/specsmd/src/gate/**`: `selectRoles` (`gate/verifiers/registry.ts`), `resolveEffectiveConfig` and
  `normalizeOverride` (`gate/tests/config.ts`), the state snapshot of `init`, the loop-state schema.
- Bolt frontmatter validation of `aidlc-run start` for `verification.roles_selected_by`.
- Test fixtures that run `aidlc-gate init` gain explicit `verification.roles` and `verification.roles_selected_by`.

## Assigned Requirements

FR-10 (tool side)

## Stories

- init-refuses-unselected-roles (Must)
- selection-recorded-in-state (Must)

## Dependencies

Bolt requires `publish-merge-command-3bf017c1` because its owned paths include `integrations/specsmd/src/**`.

## Technical Constraints

- `default_roles` stays a valid key of `verification.yaml`, used only as the suggested selection.
- Reserved values of `roles_selected_by` are compared case-insensitively after trimming.
- The bolt overrides the type to `simple-construction-bolt` (developer decision 2026-12-16).
- Bolts with an existing `verification/state.json` keep their snapshot.
