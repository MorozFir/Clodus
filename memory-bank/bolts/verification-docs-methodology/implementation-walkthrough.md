---
stage: implement
bolt: verification-docs-methodology
created: 2026-10-06T03:03:40Z
---

## Implementation Walkthrough: verification-docs

### Summary

Two bilingual guides were written: the AI-DLC methodology guide and the vendoring/upgrade guide, each as an English
file under `docs/en/aidlc/` and a Russian mirror under `docs/ru/aidlc/` with identical structure. The acceptance checks
were written first and observed failing (48 of 49 failed with missing files) before any document existed.

### Structure Overview

Methodology guide: purpose, components, phases and entry points, memory-bank layout, intent -> unit -> story -> bolt,
inception and checkpoints, construction (bolt types, stages, checkpoints, stage advancement), operations, scripts,
symbolic identifiers, Git workflow and branch naming, configuration, usage example, operational notes, related
documents. Vendoring guide: purpose, terms, layout, manifest fields, mapping, patch set (format, one section per
patch, known upstream issues, overlay), command reference of `aidlc-sync` (invocation, `status`, `verify`, `doctor`,
`materialize`, `patch`, `upgrade`), exit codes, upgrade procedure with a worked conflict example, failure modes,
operational notes, related documents.

### Completed Work

- [x] `docs/en/aidlc/methodology.md` - methodology guide (English)
- [x] `docs/ru/aidlc/methodology.md` - methodology guide (Russian mirror)
- [x] `docs/en/aidlc/vendoring.md` - vendoring and upgrade guide (English)
- [x] `docs/ru/aidlc/vendoring.md` - vendoring and upgrade guide (Russian mirror)
- [x] `memory-bank/bolts/verification-docs-methodology/checks/docs.test.mjs` - acceptance checks (`node --test`)
- [x] `memory-bank/intents/.gitkeep`, `memory-bank/bolts/.gitkeep` - removed (coordinator note 1); the patched
      `artifact-validator.cjs` now reports 0 issues

### Key Decisions

- **Sources of truth**: the materialized files and the built CLI were preferred over design text and research; all
  CLI outputs in the vendoring guide are captured from real runs on this repository or on scratch clones of it
  (drift, `materialize`, `patch record|drop`, a conflicting `upgrade --source dir` to a synthetic `v0.1.75` with
  `--continue`). The diff3 markers of the worked example are the real output of the tool.
- **Neutral wording (decision 6)**: phases, phase definition files, command files, skill files, role definition
  copies; agent-specific names appear only as `.claude/` and `.specsmd/` paths or command names inside code spans.
  The tool key of the installed manifest is described as "the key that selects the `.claude/` layout" and omitted from
  the manifest excerpt.
- **Parity by construction**: code blocks are byte-identical in both languages (outputs and commands are English by
  nature); Mermaid labels are translated with the same shape; tables keep the same rows and columns; inline code and
  links are identical per section.
- **Tables**: pipe characters inside code spans of tables are escaped (`\|`); alternatives with pipes are moved into
  lists below the tables.

### Deviations from Plan

- The check "every concrete path in code exists" received an explicit allowlist of three paths that do not exist by
  definition (`vendor/specsmd/.lock`, `.specsmd/skills/`, `.specsmd/bolt-types/`); approved by the coordinator
  (option A). No other relaxation.
- The doc `docs/*/aidlc/methodology.md` links to `../verification/loop.md`, a page of this intent created by bolt
  `verification-docs-loop` (allowed by the link check for intent pages listed in design section 1).

### Dependencies Added

None.

### Developer Notes

- `aidlc-sync` is not linked into `node_modules/.bin`; the guides add `integrations/specsmd/bin` to `PATH`.
- `status-integrity.cjs` reports `requirements.md` of the intent as `units-defined` while `construction` is expected
  (a unit is now `in-progress`); the intent file is outside this bolt's ownership.
