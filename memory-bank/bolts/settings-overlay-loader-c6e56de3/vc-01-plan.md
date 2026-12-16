---
stage: plan
bolt: settings-overlay-loader-c6e56de3
created: 2026-12-16T13:49:44Z
---

# Plan - settings-overlay

## Objective

One loader applies `memory-bank/<name>.local.yaml` over `memory-bank/<name>.yaml` for `git.yaml`, `execution.yaml`
and `autonomy.yaml` under a key classification. Stories: `local-overlay-loader`, `key-classification`.

## Criteria

### local-overlay-loader

- `local-overlay-loader#AC-1`: For `git.yaml`, `execution.yaml` and the autonomy settings file a `<name>.local.yaml` next to it overrides its keys (maps merged per key, scalars and lists replaced); an absent personal file changes nothing.
- `local-overlay-loader#AC-2`: `model-selection.local.yaml` keeps its current behavior.
- `local-overlay-loader#AC-3`: An invalid personal file is reported with its path and the tools exit with the existing configuration error code.
- Edge cases: `none`

### key-classification

- `key-classification#AC-1`: Every key of the four files is classified `project`, `personal` or `both` in one table.
- `key-classification#AC-2`: A `project` key in a personal file is refused with an error that names the file and key.
- `key-classification#AC-3`: The table is the source of the key list in the documentation.
- Edge cases: `none`

## Scope

Profile: `ts`

- `production_globs`: `integrations/specsmd/src/**/*.ts`, limited by `owned_paths` of the bolt
- `test_globs`: profile defaults
- `stub_files`: `integrations/specsmd/src/shared/settings-overlay.ts`
- Public interfaces touched: in `src/shared/settings-overlay.ts` the classification table `SETTINGS_KEYS`, the overlay
  functions and `renderSettingsKeys()`; `loadGitConfig`, `loadExecutionSettings`, `readProjectFile`,
  `resolveProjectLevel`

## Developer decisions

- Verifier roles: security, functional (selected by Egor Morozov).
- Every autonomy level key (`default_level` and any key that sets or raises a level) is `project`: a personal
  `autonomy.local.yaml` with such a key is refused with an error naming the file and the key. The level changes only
  through `aidlc-run autonomy set`. Hook files stay out of scope.

## Classification

Top-level keys; nested keys take the class of their top-level key.

| File | `project` | `personal` | `both` |
|------|-----------|------------|--------|
| `git.yaml` | `target_branch`, `base_branch`, `protected_branches`, `remote`, `bolt_branches`, `bolt_integration`, `merge_strategy`, `pr_tool`, `name_max_length`, `commit`, `merge_request`, `suite` | | `schema`, `worktree_provider`, `worktree_root` |
| `execution.yaml` | `orca_required`, `accept_coordinator_prompts`, `audit_log`, `subagent_resume` | | `schema`, `backend`, `cost`, `max_parallel_bolts`, `verifiers_per_bolt`, `max_parallel_refuters`, `min_free_memory_mb`, `tests` |
| `autonomy.yaml` | `default_level`, `history` | | `schema`, `notify` |
| `model-selection.yaml` | `constraints`, `prices`, `on_unavailable`, `default_client`, `discovery`, `effort_by_complexity`, `free_routing` | `client`, `executor`, `available_models`, `unavailable_models` | `schema`, `clients`, `stages`, `tiers` |

- `subagent_resume` is `project` because `src/run/questions/bridge-subagent.ts` (outside `owned_paths`) reads it from
  `execution.yaml` directly; a personal value would be ignored without an error.
- The `model-selection.yaml` row describes the existing loader, which is not changed.

## Design

- Each loader validates the project file alone first, so its errors keep naming the project file, then refuses unknown
  and `project` keys of the personal file, merges and validates the result; errors of this step name the personal file.
- `schema` is optional in a personal file and equals the project schema when present.
- A missing project file takes the defaults and the personal file still applies.
- `aidlc-run autonomy set` rewrites the project file from its own content; personal keys never enter it.
- With only a personal `notify` block the level stays `supervised` with source `default`.
- `git.yaml` read from a commit (`src/git/suite/topic-suite.ts`) takes no overlay.
- Exit codes on an invalid personal file stay those of each loader: git 7, execution 5, autonomy 5.

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `local-overlay-loader#AC-1` | `src/shared/settings-overlay.test.ts` :: merge rules, absent file, one group per wired loader | |
| `local-overlay-loader#AC-2` | `src/shared/settings-overlay.test.ts` :: model-selection row of the table agrees with the existing personal loader | |
| `local-overlay-loader#AC-3` | `src/shared/settings-overlay.test.ts` :: path and exit code of an invalid personal file, per loader | |
| `key-classification#AC-1` | `src/shared/settings-overlay.test.ts` :: every key each loader accepts is classified once | |
| `key-classification#AC-2` | `src/shared/settings-overlay.test.ts` :: project key refused with file and key; autonomy level keys | |
| `key-classification#AC-3` | `src/shared/settings-overlay.test.ts` :: key list rendered from the table | the documentation text belongs to unit `installer-docs`; checked at CP-C |

## Properties

- `local-overlay-loader#AC-1`: For any pair of mappings, the overlay SHALL keep every base key absent from the personal
  mapping, take every personal scalar or list value unchanged and leave object prototypes unchanged.
- `key-classification#AC-2`: For any personal document with a `project` key, the loader SHALL refuse it and name the
  file and the key.

## Security Surface

- Entry points: the three new `*.local.yaml` readers.
- Trust boundaries: an untracked file, writable without review, changes tool behavior.
- Sinks: worktree root (file system writes; the confinement check applies to the merged value), test and scheduler
  limits, `notify.command` (a program run by `aidlc-run inbox`; `notify` is `both`, so a personal file selects the
  program).

## Loop Settings

- Review: one review round after the green gate, at the end of the bolt (`loop.rule_version` 2 of the snapshot)
- `max_fix_passes`: 1 (project default 1)
- Justification: two stories and six criteria; the default is kept.

## Loop Overrides

none

## Prior Decisions

`memory-bank/standards/decision-index.md` does not exist. `coding-standards.md`, "Security and Enforcement": the
refusal of level keys is enforced by the loader that reads them.
