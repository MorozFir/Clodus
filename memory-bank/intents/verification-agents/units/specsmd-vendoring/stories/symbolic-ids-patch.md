---
id: symbolic-ids-patch
unit: specsmd-vendoring
intent: verification-agents
status: complete
priority: must
created: 2026-10-05T13:50:00.000Z
assigned_bolt: specsmd-vendoring-patch-set
implemented: true
---

# Story: symbolic-ids-patch

## User Story

**As a** team member using AI-DLC skills
**I want** all materialized AI-DLC files to use symbolic ids (`{intent-slug}`, `{unit-slug}`, `{story-slug}`, `{unit-slug}-{bolt-slug}`)
**So that** skills, templates and the validator follow CLAUDE.md §4 and branches can create ids without collisions

## Acceptance Criteria

- [ ] **Given** the current local edit of `.specsmd/aidlc/memory-bank.yaml`, **When** the patch is started, **Then** that edit is captured first with `patch record symbolic-ids` before any `materialize`
- [ ] **Given** the materialized tree, **When** it is searched for `{NNN}`, `{UUU}`, `{SSS}`, `{BBB}` and `3-digit`, **Then** no occurrence remains in the 24 files listed in research R1 §3
- [ ] **Given** `bolt-plan.md` §7.2, **When** it is read, **Then** it instructs symbolic bolt ids and the collision check against `memory-bank/`, `git branch -a` and `git ls-tree` of `dev`
- [ ] **Given** `artifact-validator.cjs` on this repository's memory-bank, **When** it runs, **Then** symbolic intent, unit, story and bolt names produce no naming errors and legacy `001-x` names still pass
- [ ] **Given** the patch, **When** `aidlc-sync verify` runs, **Then** it exits 0 and the manifest entry has summary, rationale `CLAUDE.md section 4` and all targets

## Technical Notes

- Scope and replacements: design 3.4 table, row `symbolic-ids`; also `agents/inception-agent.md` bolt path and `bolt-template.md` id example.
- Prompt edits keep upstream wording style; only naming text changes.
- Executor profile opus: edits are prompt text in 24 files and must stay coherent.

## Dependencies

### Requires
- import-pristine-upstream
- materialize-from-pristine
- record-and-rebase-patches

### Enables
- stale-paths-patch
- aidlc-methodology-guide

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Examples that show numeric ids as legacy input | rewritten to symbolic examples; validator regex still accepts numeric names |
| `bolt-complete.cjs` numeric-prefix lookup | kept (code unchanged, comments only), symbolic ids already work |
| Upstream upgrade touches the same lines | handled by upgrade conflict flow |

## Out of Scope

- Dashboard and VS Code extension parsers (not vendored)
