---
stage: implement
bolt: settings-overlay-loader-c6e56de3
created: 2026-12-16T14:51:10Z
---

# Implementation Notes - settings-overlay

## Summary

The git, execution and autonomy loaders apply `memory-bank/<name>.local.yaml` over the project file under one
classification table, which also renders the key list. All 20 tests of the bolt pass.

## Files Changed

- [x] `integrations/specsmd/src/shared/settings-overlay.ts` - classification table, merge, reading and refusal of
  personal files, Markdown key list; replaces the stub
- [x] `integrations/specsmd/src/git/config/config.ts` - validates the project file including the branch names, then
  applies `git.local.yaml`; problems of the merged configuration are prefixed with the personal file path
- [x] `integrations/specsmd/src/run/execution-config.ts` - validates the project file, then applies
  `execution.local.yaml` and validates the merged document
- [x] `integrations/specsmd/src/autonomy/level.ts` - reads the project file and `autonomy.local.yaml`; exposes the
  project file alone and the effective settings separately
- [x] `integrations/specsmd/src/autonomy/set-level.ts` - rewrites the project file from its own content only

## Decisions

- **One reader for personal files**: unknown keys, `project` keys, a differing `schema`, invalid YAML and non-mapping
  documents are refused in one place; each loader supplies its own error class, which keeps the exit codes.
- **Separate project and effective autonomy settings**: level resolution and `autonomy set` use the project file alone;
  the notification reader receives the merged `notify` block.
- **Explicit `null` in a personal file**: treated as a scalar that replaces the project value. In `execution.yaml` an
  empty `tests` or `cost` section therefore gives the defaults of that section.

## Deviations

None

## Conflicts Raised

None

## Green Gate

- Last green report: `verification/gates/green-0-4.json`, passed, reviewed tree `857b6de0`, run by the coordinator
- Attempts in this round: 4; attempts 1-2 timed out, attempt 3 failed on a full `/tmp`

## Dependencies Added

None

## Developer Notes

- Checks: typecheck and lint pass. Overlay, git configuration, execution configuration, `config-init` and git hook
  tests: 376 passed, 0 failed. prettier was applied afterwards by the coordinator.
  The 11 failures listed below did not reproduce in the green gate run without the worker role.
- Autonomy and questions tests: 241 passed, 11 failed, in `autonomy-level.test.ts` and `decide-allowed.test.ts`. The
  shell has `AIDLC_ROLE="worker"`; `autonomy set` refuses that role with exit 3 before reading any argument, in
  `commands.ts`, which this bolt does not change. The reported messages name that refusal or show exit code 3. These
  tests were not run without the role or at the previous commit.
- Follow-up outside this bolt: `src/run/questions/notify.ts` reports an invalid personal `notify` value against
  `memory-bank/autonomy.yaml` (accepted by the coordinator).
- Not checked: whether `.gitignore` covers the three new `*.local.yaml` files; the listed entries include only
  `model-selection.local.yaml`.
