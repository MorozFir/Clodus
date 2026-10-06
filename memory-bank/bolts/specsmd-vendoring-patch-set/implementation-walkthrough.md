---
stage: implement
bolt: specsmd-vendoring-patch-set
created: 2026-10-06T02:42:23Z
---

## Implementation Walkthrough: specsmd-vendoring

### Summary

The three upstream patches of design 3.4 are recorded with `aidlc-sync patch record` in the order `symbolic-ids`,
`stale-paths`, `agent-frontmatter`. The working files equal pristine + mapping + patches: `aidlc-sync verify` and
`aidlc-sync doctor` exit 0 on the repository. No code under `integrations/specsmd/` was changed; patch files and the
`patches:` section of `UPSTREAM.yaml` were written only by the tool.

### Structure Overview

Order of work (test-first): acceptance check script written and run red (24 of 25 failing for the expected reasons),
then the existing `memory-bank.yaml` edit captured as `symbolic-ids` in its own commit (`67eb4dc`) before any other
change and without any `materialize` run, then the remaining `symbolic-ids` targets, then `stale-paths`, then
`agent-frontmatter`; each patch committed separately.

### Completed Work

- [x] `vendor/specsmd/patches/symbolic-ids.patch` - 30 targets under `.specsmd/aidlc/`:
  - `memory-bank.yaml`: captured local naming edit; structure comments `{intent-slug}`/`{unit-slug}`; unit note now
    "unique across the repository and all branches" (design 10.1 mitigation for `updateUnitStatus`).
  - 24 files of R1 §3: `{NNN}-{intent-name}` -> `{intent-slug}`, `{UUU}-{unit-name}` -> `{unit-slug}`,
    `{SSS}-{title-slug}`/`{SSS}-{story-slug}` -> `{story-slug}`, `{BBB}-{unit-name}` -> `{unit-slug}-{bolt-slug}`;
    numeric example names (`001-auth-service`, `001-user-signup`, `016-analytics-tracker`, ...) -> symbolic examples
    (`auth-service-foundation`, `user-signup`, `analytics-tracker-events`, ...).
  - `skills/inception/bolt-plan.md` §7.2: symbolic bolt id rule, collision check in `memory-bank/`, `git branch -a`,
    `git ls-tree -r --name-only dev memory-bank/bolts/`; order through `requires_bolts`/`enables_bolts`.
  - `skills/construction/bolt-replan.md` "Determine next bolt ID" and split step, `skills/inception/intent-create.md`
    intent naming rule: same symbolic rule and collision check.
  - `scripts/artifact-validator.cjs`: naming regex `^[a-z0-9]+(?:-[a-z0-9]+)*$` for intent/unit/story/bolt (legacy
    `001-x` still matches) and the four messages.
  - `scripts/bolt-complete.cjs`: comment lines only (usage examples, file tree); numeric-prefix lookup code unchanged.
  - `agents/inception-agent.md` bolt path, `templates/construction/bolt-template.md` id, unit, intent and example.
  - Extension approved by the coordinator (option A): `skills/master/analyze-context.md` (bolt lookup glob
    `bolt-{unit}-*` replaced by a frontmatter `unit` match), `skills/construction/{navigator,bolt-list}.md`,
    `templates/construction/bolt-types/ddd-construction-bolt.md` (numeric examples). ADR numbering kept.
- [x] `vendor/specsmd/patches/stale-paths.patch` - 9 targets: the 8 command/agent copies (identical hunks) and
  `.specsmd/aidlc/agents/operations-agent.md` (`menu` -> `skills/operations/navigator.md`, `rollback` row removed).
- [x] `vendor/specsmd/patches/agent-frontmatter.patch` - `name: specsmd-<x>-agent` above `description` in the 4
  agent copies.
- [x] `vendor/specsmd/UPSTREAM.yaml` - three `patches:` entries with summary, rationale, targets, base/result sha256.
- [x] `memory-bank/bolts/specsmd-vendoring-patch-set/checks/patch-set.test.mjs` - acceptance checks (`node --test`).

### Key Decisions

- **Operations `menu` command kept, pointed at `navigator.md`**: mirrors `agents/inception-agent.md`, which already maps
  its `menu` command to `skills/inception/navigator.md`; the "Execute `menu` skill" lines stay valid.
- **Illustrative path kept**: `` `{unit}/deployment/` `` in the operations command is a placeholder relative to the unit
  directory, left unchanged and named in the `stale-paths` summary.
- **Checks live in the bolt folder**: `src/vendor/` is owned by `specsmd-vendoring-sync-cli`; the stale-paths story
  allows a script in the bolt.
- **`.specsmd/manifest.yaml` unchanged**: `materialize` is idempotent on it (same flow, version and tools) and reports
  no file to change.

### Deviations from Plan

- `symbolic-ids` targets extended by four files (coordinator decision, recorded in the construction log and the patch
  summary).

### Dependencies Added

None. Root `npm ci` (git-ignored `node_modules/`) provides `fs-extra`, `js-yaml`, `yaml` and the `dist/` build.

### Developer Notes

- Remaining validator output on this repository: 2 naming errors for `memory-bank/intents/.gitkeep` and
  `memory-bank/bolts/.gitkeep` (placeholder files, not artifact names; the upstream regex reported them as well).
  Before this bolt: 80 naming errors.
- `status-integrity.cjs` reports `specsmd-vendoring` unit status `stories-defined` vs expected `in-progress`; it is
  resolved by `bolt-complete.cjs` of this bolt (last bolt of the unit).
