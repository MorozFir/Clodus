---
stage: plan
bolt: specsmd-vendoring-patch-set
created: 2026-10-05T22:00:00Z
---

## Implementation Plan: specsmd-vendoring

### Objective

Record the three upstream patches of design 3.4 (`symbolic-ids`, `stale-paths`, `agent-frontmatter`) with
`aidlc-sync patch record`, in this order, so that the materialized files (`.specsmd/aidlc/**`,
`.claude/{commands,agents}/specsmd-*.md`, `.specsmd/manifest.yaml`) equal pristine + mapping + patches and
`aidlc-sync verify` / `doctor` exit 0 on this repository.

### Deliverables

- `vendor/specsmd/patches/symbolic-ids.patch`, `stale-paths.patch`, `agent-frontmatter.patch`.
- `vendor/specsmd/UPSTREAM.yaml` `patches:` entries (id, file, summary, rationale, targets, base/result sha256), written
  by the tool only.
- Edited materialized files (working tree == target tree), `.specsmd/manifest.yaml` unchanged unless `materialize`
  rewrites it.
- Acceptance check script `memory-bank/bolts/specsmd-vendoring-patch-set/checks/patch-set.test.mjs` (`node --test`),
  written before the edits (story `stale-paths-patch` technical note allows a script in the bolt; `src/vendor/` is owned
  by `specsmd-vendoring-sync-cli`).
- `implementation-walkthrough.md`, `test-walkthrough.md`.

### Scope of `symbolic-ids`

Design 3.4 target list (24 files of R1 §3 + `memory-bank.yaml` + `agents/inception-agent.md` bolt path +
`bolt-template.md` id example), extended by coordinator decision (2026-10-05, option A) with
`skills/master/analyze-context.md` (functional glob `bolt-{unit}-*`), `skills/construction/navigator.md`,
`skills/construction/bolt-list.md`, `templates/construction/bolt-types/ddd-construction-bolt.md` (numeric examples).
The extension is stated in the patch summary.

Replacements: `{NNN}-{intent-name}` -> `{intent-slug}`, `{UUU}-{unit-name}` -> `{unit-slug}`, `{SSS}-{title-slug}` ->
`{story-slug}`, `{BBB}-{unit-name}` -> `{unit-slug}-{bolt-slug}`; numeric example names -> symbolic examples;
`bolt-plan.md` §7.2 -> symbolic bolt id + collision check (`memory-bank/`, `git branch -a`, `git ls-tree` of `dev`);
validator regex `^\d{3}-.+$` -> `^[a-z0-9]+(?:-[a-z0-9]+)*$` and its messages; `bolt-complete.cjs` comments only.
ADR numbering (`adr-001-*`) is not an artifact id and is kept.

### Dependencies

- `aidlc-sync` (bolt `specsmd-vendoring-sync-cli`): `patch record`, `verify`, `doctor`, `materialize`.
- Root `npm ci` (git-ignored `node_modules/`) for `fs-extra`/`js-yaml` (validator) and the `dist/` build.

### Technical Approach

1. Write the check script from the acceptance criteria and edge cases; run it, observe failures for the right reason.
2. `patch record symbolic-ids --files .specsmd/aidlc/memory-bank.yaml` first (captures the existing local edit before any
   `materialize`); commit.
3. Edit the remaining symbolic-ids targets; re-record `symbolic-ids` with all targets; `verify` exits 0.
4. Edit command/agent copies identically + `operations-agent.md`; `patch record stale-paths`.
5. Add `name: specsmd-<x>` above `description` in `.claude/agents/specsmd-*.md`; `patch record agent-frontmatter`.
6. `materialize` (no `--force`) must report no drift; `verify`, `doctor`, `npm run check`, validator, check script green.

### Acceptance Criteria

- [ ] symbolic-ids: capture first; no `{NNN}`/`{UUU}`/`{SSS}`/`{BBB}`/`3-digit` in the 24 files (and the whole
      materialized tree); `bolt-plan.md` §7.2 symbolic rule + collision check; validator: symbolic and legacy names
      pass; `verify` 0; entry has summary, rationale `CLAUDE.md section 4`, all targets.
- [ ] stale-paths: every backtick path in command/agent copies exists; construction "Plan Bolts" -> inception
      `bolt-plan`; `operations-agent.md` without `menu.md`/`rollback.md`; `verify` 0; order after `symbolic-ids`;
      both copies patched identically.
- [ ] agent-frontmatter: `name: specsmd-<x>` + original `description`; command vs agent copy differ only by the
      `name` line; `doctor` reports no missing `name`.
