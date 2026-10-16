---
stage: implement
bolt: model-selection-docs-guide
created: 2026-10-15T21:46:07Z
---

## Implementation Walkthrough: model-selection-docs

### Summary

Bilingual documentation of model selection: a guide, a configuration and command reference and the cost and quality
measurement procedure in `docs/en/model-selection/` and `docs/ru/model-selection/`, plus a "Model selection" section,
documentation links and layout rows in both READMEs. The merged parts are documented from the code, and every command
example was produced by running the command on a demo root; the parts of the two unmerged bolts follow `design.md` and
their plans and are listed below for alignment.

### Structure Overview

Three pages per language with the same file names, section numbers, tables and byte-identical code blocks. `guide.md`
explains concepts, layers, rubric, discovery, delegation, run records, troubleshooting and operations;
`configuration.md` is the key-by-key reference of every file and every `aidlc-models` command; `measurement.md` is the
Operations procedure for the business goals. The README sections summarize the capability and link the pages.

### Completed Work

- [x] `docs/en/model-selection/guide.md` - guide: purpose, components and flow, concepts (scales, client profiles, the
  29 catalogue stages with the source of each key, executors), layers and precedence, constraints, unavailable models,
  client choice, frozen assignment, pin and legacy `executor`, resolution before discovery, complexity rubric, model
  discovery, delegation with and without Orca including the `Agent` guard, AI-DLC wiring, run records and report,
  end-to-end example, troubleshooting table, operational notes.
- [x] `docs/en/model-selection/configuration.md` - reference: files, scales, catalogue keys, project keys, personal
  keys, candidate file, `models` block of `bolt.md`, frozen assignment, run record fields, validation rules, global
  options, exit codes and every command (`resolve`, `freeze`, `complexity`, `doctor`, `discover`, `delegate`,
  `record`, `summary`, `report`), hooks.
- [x] `docs/en/model-selection/measurement.md` - procedure: goals and thresholds, reference bolts, the two assignments,
  worktree setup, run, cost and quality evaluation, result record.
- [x] `docs/ru/model-selection/guide.md`, `configuration.md`, `measurement.md` - Russian mirrors (written by three
  delegated runs on model `sonnet`, reviewed and aligned in terminology: "персональные настройки", "роли проверки",
  "Bash-защита", "intent", "шлюз", "базовый вариант", "пин").
- [x] `integrations/specsmd/src/models/config/docs-examples.test.ts` - extracts the YAML blocks of
  `docs/{en,ru}/model-selection/*.md`, requires the same blocks in both languages and validates each with its loader
  (project rules, personal settings, candidate file, `bolt.md` models block, catalogue client descriptors).
- [x] `README.md`, `README.ru.md` - purpose list item, layout rows (catalogue, `aidlc-models`, model rules files),
  documentation links, section "Model selection" / "Выбор моделей" with three commands.

### Key Decisions

- **Examples from real runs**: discovery, complexity, freeze, resolve and both delegate outputs were run on a demo root
  built from the YAML examples of the pages (scratch scripts `setup-demo.sh`, `run-example.sh`); the Orca output was
  taken in an Orca worktree, the native output outside it; the repository root is shortened to `/repo`.
- **Behavior documented as implemented**: `interactive` in project and personal stage rules is accepted but only the
  catalogue flag is read; a model whose probe failed stays in the project tier lists; a later `complexity` run without
  `--set` replaces an override; `doctor` exits 0 before discovery; secret-like keys are reported before other errors.
- **Reference bolts of the measurement (D3 revised)**: the toolkit bolts of plan D3 change `integrations/specsmd/`,
  the package that also provides the measured commands, so their replay would mix the toolkit under test with the
  product of the bolt. The reference set is three `tdd-verified-construction-bolt` bolts of intent `researcher-agent`
  whose product is outside the toolkit: `research-gateway-fetch-charset` (6, low, base `9f5159a`),
  `research-gateway-routing` (9, medium, base `a68d99f`), `research-installer-setup` (11, high, planned; measured after
  it completes). Accepted by the coordinator.
- **Vocabulary**: prose uses "native delegated run" for the executor kind `subagent`; program messages that contain
  "native subagent" are quoted in code formatting.

### Deviations from Plan

- D3 reference bolts replaced as described above.
- D6 example test: approved by the coordinator (allow-test-file); `integrations/specsmd/src/models/config/docs-examples.test.ts`
  added (test file only, no production change).

### Alignment with the merged bolts

- `model-delegation-run-records`: aligned after the merge `7e9d3f7` (feature/model-selection at `2c4a701`): guide
  sections 2 (state file `model-runs.state.json`) and 8 (record, summary and report copied from real runs, cache usage
  members, unresolved note, Orca usage, one record per role run, model match rule, cost formula with cache prices);
  configuration sections 2, 10 (fields in serialization order, cache members, forbidden field message), 12.9 to 12.11
  (cache options, text outputs, exit codes, summary rows, report columns), 13 (`subagent-stop` rule); measurement
  section 7 (report shape).
- `model-delegation-aidlc-wiring`: aligned after the merge `38dcd01` (feature/model-selection at `412c04b`): guide
  section 2 (wiring row with the tdd-verified overlay, hook wiring row), 6 (`doctor` after discovery, skipped step,
  one-time personal offer and the minimal personal file), 7.4 (stages resolved on activation, recommendation line,
  failure line), 7.5 (behavior without project rules, planning step 8 with the risk flag rules, Checkpoint 3 option 3,
  `bolt-start` steps 6, 7 and 10 with the stage brief, only Plan and Report delegated in a tdd-verified bolt, summary
  before `bolt-complete.cjs`, Role Models of the verified bolt type, `project-init` step 8), 10 (message "Model
  selection is not set up"), 11 (rules of this repository); measurement sections 2 and 6 (usage recorded
  automatically only for `aidlc-*` roles, `worker-show` of the current Orca reports no usage, no `--session-model` in
  replays). Checked with `aidlc-models doctor` on the repository rules (exit 0; roles at `medium` equal the definition
  frontmatter).

### Dependencies Added

- [x] None

### Developer Notes

- Scratch checks (scratchpad of the session): `check-mirror.py` (file names, headings, table rows and cells, lists,
  code blocks, anchors, forbidden words of design section 1, README sections) and `check-examples.mjs` (YAML examples
  with their loaders) both pass.
