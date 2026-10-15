---
stage: plan
bolt: model-selection-docs-guide
created: 2026-10-15T21:40:00Z
---

## Implementation Plan: model-selection-docs

### Objective

Write the bilingual documentation of model selection (FR-13, CLAUDE.md section 6): a guide to tiers, effort, client
profiles, the stage catalogue, the three layers and their precedence, constraints, unavailable models, the complexity
rubric, model discovery, delegation with and without Orca, run records and the report; a reference of every key of
the three configuration files and of every `aidlc-models` command with its options and exit codes; the procedure that
measures cost and quality against the all-`deep` baseline; README sections that link the guide.

### Deliverables

- `docs/{en,ru}/model-selection/guide.md`: purpose, components, concepts (tiers, effort, client profiles, stage keys
  and the built-in catalogue table, executors), layers and precedence (files, per-field merge, constraints,
  unavailable models, client choice, frozen assignment, bolt pin and the legacy `executor` field, resolution without
  discovered models), complexity rubric, model discovery, delegation with and without Orca (executor selection, Orca
  launch, native run and the `Agent` guard, session stages, AI-DLC wiring), run records and the report, an end-to-end
  example, troubleshooting, operational notes, related documents.
- `docs/{en,ru}/model-selection/configuration.md`: files, scales, every key of `.specsmd/aidlc/model-catalog.yaml`,
  `memory-bank/model-selection.yaml` and `memory-bank/model-selection.local.yaml` with type, default and effect, the
  candidate file, the `models` block of `bolt.md`, the frozen assignment file, the run record format, validation
  rules, the `aidlc-models` command line (global options, exit codes, `resolve`, `freeze`, `complexity`, `doctor`,
  `discover`, `delegate`, `record`, `summary`, `report`), the hook wiring.
- `docs/{en,ru}/model-selection/measurement.md`: goals and thresholds, reference bolts, the two assignments, worktree
  setup, run procedure, `aidlc-models report --baseline deep`, quality checks, pass criteria, result record.
- `README.md`, `README.ru.md`: section "Model selection" with the three layers, the `aidlc-models` entry points and
  links to `docs/en/model-selection/` and `docs/ru/model-selection/`; repository layout and documentation lists
  updated.
- `integrations/specsmd/src/models/config/docs-examples.test.ts` (story `model-configuration-reference`, technical
  note): extracts the YAML examples that carry a `schema:` key from both language trees and validates each with the
  loader of its schema; requires the same examples in `docs/en` and `docs/ru`. Outside the owned paths of design
  section 1: asked to the coordinator before it is written (D6).

### Dependencies

- Merged sources (read-only, documented from the code): `src/models/config`, `src/models/catalog`,
  `src/models/complexity`, `src/models/resolve`, `src/models/cli`, `src/models/discover`, `src/models/delegate`,
  `src/hook/agent-rules.ts` and the `Agent` branch of `src/hook/pre-tool-use.ts`, `.specsmd/aidlc/model-catalog.yaml`,
  `src/schema/models-{project,local}.schema.json`.
- Bolt `model-delegation-run-records` (in verification, worktree
  `feature-model-selection-construction-model-delegation-run-records-model-selection`, read-only): `record`,
  `summary`, `report`, run record schema `aidlc-model-run/v1`, usage capture in `subagent-stop`. Documented from its
  `vc-01-plan.md` decisions D1-D13 and its implementation commit; aligned with the merged code before completion.
- Bolt `model-delegation-aidlc-wiring` (planned, not started): patch `model-selection` (bolt planning, bolt start,
  project init, agent activation), overlay skill `model-setup`, tdd-verified overlay, `.claude/settings.json` matcher
  `Agent`, initial `memory-bank/model-selection.yaml`. Documented from `design.md` sections 6 and 9 and its stories;
  aligned with the merged files before completion.
- `docs/{en,ru}/verification/`, `docs/{en,ru}/git/`, `docs/{en,ru}/aidlc/`: structure, tone and cross links.
- `memory-bank/verification-calibration/` (runbook, report 2026-10-08): recall baseline of the measurement.

### Technical Approach

- Structure and tone follow `docs/en/verification` and `docs/en/git`: numbered sections, tables for keys, options and
  exit codes, fenced examples, a language link under the title, a related documents section.
- The English pages are written first from the code; the Russian pages mirror them with the same file names, section
  numbers, tables and code blocks (code blocks byte-identical).
- Every CLI example is run in this worktree against a temporary fixture root (catalogue copy, project rules, personal
  settings, bolt), and the printed output is copied from the run, not composed.
- Vocabulary (design section 1, CLAUDE.md section 1): "model", "tier", "effort", "client profile", "executor",
  "delegated stage", "role"; no LLM/AI/assistant wording and no "agent" in prose. Client and model identifiers and the
  executor kind `subagent` appear only as configuration values in code formatting; quoted program messages keep
  their text.
- Sections that depend on unmerged bolts are listed in `implementation-walkthrough.md` ("Pending alignment") and
  re-checked after the coordinator merges them into this branch.

### Decisions

- D1 Files: three pages per language (`guide.md`, `configuration.md`, `measurement.md`) as in the unit brief; the
  command reference is part of `configuration.md` (pattern of `docs/en/verification/configuration.md`).
- D2 Guide sections: the seven sections required by story `model-selection-guide` (purpose, concepts, layers and
  precedence, complexity rubric, delegation with and without Orca, run records, troubleshooting) plus components,
  model discovery, example, operational notes and related documents (CLAUDE.md section 6).
- D3 Reference bolts of the measurement: three completed `tdd-verified-construction-bolt` bolts, one per rubric level,
  so that every verification role runs: `lock-test-names-skip-markers` (score 6, low, base `2d46183`),
  `lock-test-names-runner-list` (score 8, medium, base `5060ef0`), `git-cli-worktrees-87d7fac1` (score 10, high, base
  `4c8d58b`). Base = parent of the first commit that set the bolt `in-progress`. CP3 Q5 fixed "three completed bolts"
  without naming them.
- D4 Assignments: `deep` = replay with `models.pin: { tier: deep }` in the replayed `bolt.md` (the pin without
  `stages` applies to every stage); `defaults` = replay without pin. Both use the same project rules, client, executor
  and price table; the personal file sets only `client` and `executor`.
- D5 Replay setup: one detached worktree per assignment and bolt at the bolt base revision; the AI-DLC flow, role
  definitions, hook wiring, verification and model configuration of the measured revision are copied into it; the
  commands of the measured revision run from a separate toolkit worktree; the product code and its tests stay at the
  base revision; nothing is committed, merged or pushed from a replay. Cost pass rule: measured `defaults` cost of the
  set at most 75% of the measured `deep` cost; `report --baseline deep` of the `defaults` replays is recorded as the
  repricing cross-check. Quality: recall per verifier role not lower than the 2026-10-08 calibration report for every
  role model that the defaults assign and that differs from the role definition; first-round `done` of the high bolt
  not lower than in the `deep` replay.
- D6 Example test: the story technical note places it in `src/models/config/docs-examples.test.ts`, which is outside
  the owned paths of this bolt (design section 1); the coordinator is asked. Recommended: write it (test file only,
  no production change). Fallback when refused: the examples are validated by a scratch script in stage 3 and the
  story criterion is recorded as a deviation.

### Acceptance Criteria

- [ ] `docs/en/model-selection/{guide,configuration,measurement}.md` and the `docs/ru/model-selection/` counterparts
  exist with the same file names, section numbers, tables and code blocks.
- [ ] `guide.md` has the sections purpose, concepts, layers and precedence, complexity rubric, delegation with and
  without Orca, run records and troubleshooting in both languages (story `model-selection-guide` AC-1).
- [ ] No forbidden word of design section 1 appears in the new pages and README sections (AC-2).
- [ ] `configuration.md` lists every key of the catalogue, project and personal schemas with defaults and every
  `aidlc-models` command with options and exit codes (story `model-configuration-reference` AC-1).
- [ ] Each YAML example with a `schema:` key validates with its loader in the example test (AC-2).
- [ ] `README.md` and `README.ru.md` contain the same new section with links to `docs/en` and `docs/ru` (story
  `readme-model-selection`).
- [ ] `measurement.md` names the reference bolts, the two assignments, the worktree setup, the
  `report --baseline deep` command and the thresholds (cost -25%, recall not lower) in both languages (story
  `measurement-procedure`).
- [ ] CLI examples are copied from real runs; sections that depend on unmerged bolts are aligned after the merges.
