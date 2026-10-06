---
stage: plan
bolt: verification-docs-methodology
created: 2026-10-06T02:47:08Z
---

## Implementation Plan: verification-docs

### Objective

Write two bilingual guides (en/ru, identical structure and content) per CLAUDE.md §5-§6 and design section 1:

- `docs/{en,ru}/aidlc/methodology.md` — how AI-DLC works in this repository (story `aidlc-methodology-guide`).
- `docs/{en,ru}/aidlc/vendoring.md` — vendored base, patch set and `aidlc-sync` (story `vendoring-upgrade-guide`).

### Deliverables

- `docs/en/aidlc/methodology.md`, `docs/ru/aidlc/methodology.md`
- `docs/en/aidlc/vendoring.md`, `docs/ru/aidlc/vendoring.md`
- Acceptance checks `memory-bank/bolts/verification-docs-methodology/checks/docs.test.mjs` (`node --test`), written
  before the documents and observed failing first.
- Removal of `memory-bank/intents/.gitkeep` and `memory-bank/bolts/.gitkeep` (coordinator note 1: the only two
  naming errors of the patched `artifact-validator.cjs`; both directories are non-empty).

### Dependencies

- `specsmd-vendoring-patch-set` (complete, merged into the work branch): the materialized `.specsmd/aidlc/**`,
  `.claude/{commands,agents}/specsmd-*.md`, `vendor/specsmd/UPSTREAM.yaml`, `vendor/specsmd/patches/*.patch`.
- Built `aidlc-sync` (`npm ci` builds `integrations/specsmd/dist/`): command list, flags and outputs are copied from
  `aidlc-sync --help`, `<command> --help` and real runs on this repository.
- Research R1 §4 (methodology facts), design sections 3 and 9.2 (vendoring contract), inception-log "Human review"
  decision 6 (neutral wording; `.claude/` paths may be named; no agent/model words).

### Technical Approach

- Sources of truth, in order: materialized (patched) files and the built CLI, then design, then R1. Where upstream
  wording differs from the patched files, the patched behavior is documented (story edge case).
- Wording: phases, phase definition files, entry command files, skill files, roles. Agent-specific identifiers appear
  only as paths or command names inside code spans (`.claude/commands/specsmd-construction-agent.md`,
  `/specsmd-construction-agent`), never in prose.
- Methodology guide sections: purpose; components; phases and entry points; memory-bank layout; intent -> unit ->
  story -> bolt; inception and checkpoints; construction: bolt types, stages, checkpoints, stage advancement;
  operations; scripts (`bolt-complete.cjs`, `artifact-validator.cjs`, `status-integrity.cjs`); symbolic ids
  (CLAUDE.md §4); Gitflow and work branch naming (CLAUDE.md §3); configuration; end-to-end usage example; operational
  notes and known limitations; related documents.
- Vendoring guide sections: purpose; terms; layout; manifest `UPSTREAM.yaml` fields; mapping; patch set (each patch
  with targets and rationale); `aidlc-sync` commands with examples and real outputs; exit codes; upgrade procedure
  (design 9.2) with a worked conflict example using real `git merge-file --diff3` markers with the labels used by the
  tool (`patched`, `base`, `upstream`); failure-mode table; known upstream issues not patched (design 3.4); warning
  against `npx specsmd install|uninstall`; operational notes.
- Mermaid diagrams for the artifact hierarchy, the branch flow and the build of target files.
- Russian files mirror the English files heading by heading, table by table; code blocks are byte-identical.

### Acceptance Criteria

Story `aidlc-methodology-guide`:

- [ ] en/ru methodology files have identical structure and content (headings, tables, code blocks, links, code spans).
- [ ] Covers phases and roles, memory-bank layout, intent -> unit -> story -> bolt, bolt types and stages, checkpoints,
      scripts (`bolt-complete.cjs`, validator, status-integrity), symbolic ids and branch naming of CLAUDE.md §3-§4.
- [ ] Facts match R1 §4 and the patched files (paths exist, stage names equal `### Stage N:` headings, script
      behavior as observed).
- [ ] No agent/LLM/assistant/vendor-model wording (CLAUDE.md §1).

Story `vendoring-upgrade-guide`:

- [ ] en/ru vendoring files have identical structure and content.
- [ ] Documents layout, manifest fields, mapping, each patch with rationale, all `aidlc-sync` commands with examples,
      exit codes, the upgrade procedure of design 9.2 and the failure-mode table.
- [ ] Lists known upstream issues not patched (design 3.4) and warns against `npx specsmd install|uninstall`.
- [ ] Command examples match `aidlc-sync --help`: every command, sub-command and flag of the built CLI is documented,
      and no documented flag is unknown to the CLI.
- [ ] Conflict resolution walkthrough includes a worked example with diff3 markers.
- [ ] No agent/LLM/assistant/vendor-model wording.
