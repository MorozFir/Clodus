---
stage: test
bolt: settings-overlay-loader-c6e56de3
created: 2026-12-16T15:00:00Z
---

# Test Plan - settings-overlay

## Summary

One test file, `integrations/specsmd/src/shared/settings-overlay.test.ts`, with 20 tests, 2 of them property tests.
Families of cases (merge rules, invalid personal files per loader, project keys per file) are case tables inside one
test each, so every test name is a literal. Loader tests write `memory-bank/<name>.yaml` and `<name>.local.yaml` into a
temporary root and call the public loaders (`loadGitConfig`, `loadExecutionSettings`, `readProjectFile`,
`resolveProjectLevel`, `readNotifySettings`, `setProjectLevel`); table tests read `SETTINGS_KEYS`, `overlaySettings`
and `renderSettingsKeys` of the stub. Expected values come from the stories and the Classification and Design sections
of `vc-01-plan.md`.

Interpretations fixed by the tests:

- Maps are merged per key at every depth; a map replaces a scalar and a scalar replaces a map.
- `overlaySettings(base, null)` (no personal file) returns a value equal to `base`.
- An error about the personal file contains its repository-relative path `memory-bank/<name>.local.yaml` (an absolute
  path contains it too) and names the key as a whole word; `AutonomyConfigError.file` is the relative path.
- `renderSettingsKeys()` prints one line per classified key that contains `` `<file>` ``, `` `<key>` `` and its class
  word, and no other line names a classified key of a file.

## Tests

- `integrations/specsmd/src/shared/settings-overlay.test.ts` - merge rules, absent personal file, overlay property
  (`local-overlay-loader#AC-1`); personal file applied by the git, execution and autonomy loaders, removal of the
  personal file, missing project file, personal schema, `autonomy set` keeping personal keys out of the project file
  (`local-overlay-loader#AC-1`); model-selection row against the existing personal loader (`local-overlay-loader#AC-2`,
  `key-classification#AC-1`); invalid personal file per loader and worktree root confinement of the merged value
  (`local-overlay-loader#AC-3`); exact classification table and loader acceptance of its keys
  (`key-classification#AC-1`); refusal of project keys, autonomy level keys and refusal property
  (`key-classification#AC-2`); key list rendered from the table (`key-classification#AC-3`).

## Stubs

- `integrations/specsmd/src/shared/settings-overlay.ts` - written after the stub file was declared in the gate state.
  Interface the tests import: `SettingsFile`
  (`"git.yaml" | "execution.yaml" | "autonomy.yaml" | "model-selection.yaml"`), `KeyClass`
  (`"project" | "personal" | "both"`), `SETTINGS_KEYS` (one empty record per file in the stub),
  `overlaySettings(base, personal | null)` and `renderSettingsKeys()` (both raise `NotImplementedError`, declared in
  the same file).

Local red check: `npx vitest run integrations/specsmd/src/shared/settings-overlay.test.ts` - 20 tests, 20 failed:
4 with `NotImplementedError` (the three merge-rule tests including the property, and the one-line-per-key key-list
test) and 16 with `AssertionError` (empty-table preconditions, personal values not applied, personal files not
refused). No import, syntax or timeout failures.

## Traceability

The gates read exactly one fenced block with the info string `yaml aidlc-traceability` from this file, so keep a
single block and keep its keys unchanged. Test ids are `<file>::<full test name>`: the vitest full name joins the
describe and test titles with ` > `; Go uses `TestName/subtest`. Every criterion from `vc-01-plan.md` appears under
`criteria` with either `tests` or a `manual` reason. `criteria` stays a flat map keyed by criterion reference however
many criteria the bolt has; it is not split or paginated. Write `properties: []` when there are no property tests and
`extensions: {}` until the verify loop adds entries.

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "local-overlay-loader#AC-1": { tests: ["integrations/specsmd/src/shared/settings-overlay.test.ts::settings overlay > merge rules > merges maps per key and replaces scalars and lists", "integrations/specsmd/src/shared/settings-overlay.test.ts::settings overlay > merge rules > an absent personal file leaves the base unchanged", "integrations/specsmd/src/shared/settings-overlay.test.ts::settings overlay > merge rules > property: for any pair of mappings the overlay keeps base keys, takes personal scalars and lists and leaves prototypes unchanged", "integrations/specsmd/src/shared/settings-overlay.test.ts::settings overlay > loaders apply the personal file > git file: the personal file overrides its keys and keeps the other project values", "integrations/specsmd/src/shared/settings-overlay.test.ts::settings overlay > loaders apply the personal file > execution file: the personal file overrides its keys and merges maps per key", "integrations/specsmd/src/shared/settings-overlay.test.ts::settings overlay > loaders apply the personal file > autonomy file: a personal notify block is merged per key and keeps the project level", "integrations/specsmd/src/shared/settings-overlay.test.ts::settings overlay > loaders apply the personal file > removing the personal file restores the project values of each loader", "integrations/specsmd/src/shared/settings-overlay.test.ts::settings overlay > loaders apply the personal file > a missing project file takes the defaults and the personal file still applies", "integrations/specsmd/src/shared/settings-overlay.test.ts::settings overlay > loaders apply the personal file > a personal schema equal to the project schema is accepted", "integrations/specsmd/src/shared/settings-overlay.test.ts::settings overlay > loaders apply the personal file > setting the project level keeps personal keys out of the project file"] }
  "local-overlay-loader#AC-2": { tests: ["integrations/specsmd/src/shared/settings-overlay.test.ts::settings overlay > key classification > the model-selection row agrees with the existing personal loader"] }
  "local-overlay-loader#AC-3": { tests: ["integrations/specsmd/src/shared/settings-overlay.test.ts::settings overlay > invalid personal file > is reported with its path and the configuration exit code of each loader", "integrations/specsmd/src/shared/settings-overlay.test.ts::settings overlay > invalid personal file > git file: a personal worktree root outside the repository parent is refused"] }
  "key-classification#AC-1": { tests: ["integrations/specsmd/src/shared/settings-overlay.test.ts::settings overlay > key classification > classifies every key of the four files exactly as the project table", "integrations/specsmd/src/shared/settings-overlay.test.ts::settings overlay > key classification > every key of the git, execution and autonomy rows is a key its project loader accepts", "integrations/specsmd/src/shared/settings-overlay.test.ts::settings overlay > key classification > the model-selection row agrees with the existing personal loader"] }
  "key-classification#AC-2": { tests: ["integrations/specsmd/src/shared/settings-overlay.test.ts::settings overlay > project keys in the personal file > refuses every project key of the git, execution and autonomy files naming the file and the key", "integrations/specsmd/src/shared/settings-overlay.test.ts::settings overlay > project keys in the personal file > autonomy file: a personal level key never sets the level", "integrations/specsmd/src/shared/settings-overlay.test.ts::settings overlay > project keys in the personal file > property: for any personal document with a project key the loader refuses it naming the file and the key"] }
  "key-classification#AC-3": { tests: ["integrations/specsmd/src/shared/settings-overlay.test.ts::settings overlay > key list > renders one line per classified key naming the file, the key and its class", "integrations/specsmd/src/shared/settings-overlay.test.ts::settings overlay > key list > the rendered key list is built from the classification table"] }
properties:
  - { ref: "local-overlay-loader#AC-1", test: "integrations/specsmd/src/shared/settings-overlay.test.ts::settings overlay > merge rules > property: for any pair of mappings the overlay keeps base keys, takes personal scalars and lists and leaves prototypes unchanged" }
  - { ref: "key-classification#AC-2", test: "integrations/specsmd/src/shared/settings-overlay.test.ts::settings overlay > project keys in the personal file > property: for any personal document with a project key the loader refuses it naming the file and the key" }
extensions:
  "f-4b5dec27323d": { tests: ["integrations/specsmd/src/shared/settings-overlay-notify.test.ts::settings overlay personal notify block > f-4b5dec27323d an invalid key or value in the personal notify block is refused with exit 5 naming the personal file", "integrations/specsmd/src/shared/settings-overlay-notify.test.ts::settings overlay personal notify block > f-4b5dec27323d an invalid key or value in the project notify block still names the project file"], epoch: 2 }
```

## Properties

- `local-overlay-loader#AC-1`: For any pair of mappings, the overlay SHALL keep every base key absent from the personal
  mapping, take every personal scalar or list value unchanged and leave object prototypes unchanged -
  `integrations/specsmd/src/shared/settings-overlay.test.ts::settings overlay > merge rules > property: for any pair of mappings the overlay keeps base keys, takes personal scalars and lists and leaves prototypes unchanged`;
  generator: nested mappings built with `Object.fromEntries` (own data keys, as the YAML parser yields them) with keys
  including `__proto__`, `constructor`, `prototype`, `toString`, `hasOwnProperty` and short strings; values are
  strings, integers, booleans, lists of them and nested mappings; 200 runs.
- `key-classification#AC-2`: For any personal document with a `project` key, the loader SHALL refuse it and name the
  file and the key -
  `integrations/specsmd/src/shared/settings-overlay.test.ts::settings overlay > project keys in the personal file > property: for any personal document with a project key the loader refuses it naming the file and the key`;
  generator: one of the git, execution and autonomy loaders, one `project` key of its row with a string, integer or
  boolean value, plus any subset of valid `both` keys; 30 runs, each in a fresh temporary root.

## Manual Criteria

None. Note for `key-classification#AC-3`: the rendered key list is tested here; that the documentation text of unit
`installer-docs` uses it is checked at CP-C.

## Extensions

Fix pass 1, new file `integrations/specsmd/src/shared/settings-overlay-notify.test.ts` (the locked
`settings-overlay.test.ts` is unchanged). Both tests call `readNotifySettings` over a case table of five notify
defects (`enabled: "yes"`, unknown key, `repeat_after_s: -1`, empty `command`, unknown command placeholder) and assert
exit code 5, `AutonomyConfigError.file`, the path in the message and the key `notify.<key>`.

- `f-4b5dec27323d` (epoch 2): Invalid value in a personal notify block is reported against autonomy.yaml -
  `integrations/specsmd/src/shared/settings-overlay-notify.test.ts::settings overlay personal notify block > f-4b5dec27323d an invalid key or value in the personal notify block is refused with exit 5 naming the personal file`,
  `integrations/specsmd/src/shared/settings-overlay-notify.test.ts::settings overlay personal notify block > f-4b5dec27323d an invalid key or value in the project notify block still names the project file`
  (regression guard: expected to pass against the current code).
