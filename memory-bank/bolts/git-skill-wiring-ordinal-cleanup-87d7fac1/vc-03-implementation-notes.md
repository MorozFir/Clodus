---
stage: implement
bolt: git-skill-wiring-ordinal-cleanup-87d7fac1
created: 2026-10-10T15:10:00Z
---

# Implementation Notes - git-skill-wiring

## Summary

Ordinal id examples in the materialized `.specsmd/aidlc/` flow were replaced with symbolic and hashed examples. Both
vendored scripts now reject ordinal names and name the expected format. The R10 id formats are described in
`CLAUDE.md` section 4, the `naming` block of `memory-bank.yaml` and four inception skills. The change is recorded as
the new patch `ordinal-ids-cleanup`; `aidlc-sync verify` prints OK and the three locked test files pass (12 tests).

## Files Changed

- [x] `.specsmd/aidlc/scripts/bolt-complete.cjs` - rejects a bolt id that is all digits, starts with digits and `-`, or contains `/` or `\` (so `016/`, `016/..`, `../x` fail) before any path is built (non-zero exit, message names `{unit-slug}-{bolt-slug}-{intent-hash}`); the numeric-prefix bolt lookup, the unit-directory suffix match and the related header comments were removed.
- [x] `.specsmd/aidlc/scripts/artifact-validator.cjs` - intent, bolt, unit and story names that are all digits or start with digits and `-` are naming errors that state the expected kebab-case format; the existing error exit code is unchanged; the legacy comment was updated.
- [x] `.specsmd/aidlc/README.md`, `skills/construction/bolt-list.md`, `skills/construction/navigator.md`, `skills/inception/story-create.md` - ordinal examples replaced with slug and hash placeholders.
- [x] `.specsmd/aidlc/memory-bank.yaml` - `naming` formats, examples and notes carry the hashed formats, the legacy note and generation by `aidlc-git id new`.
- [x] `.specsmd/aidlc/skills/inception/{intent-create,units,story-create,bolt-plan}.md` - id format text; generation and uniqueness through `aidlc-git id new` and `aidlc-git id check` instead of the branch listing instructions.
- [x] `CLAUDE.md` - section 4 rewritten for R10; the "overrides numeric naming" sentence was dropped, the rule against ordinal ids kept.
- [x] Fix round 1: `skills/inception/bolt-plan.md` example tree, `requires_bolts`/`enables_bolts`, frontmatter `intent:` and output summary use hashed ids; `skills/inception/units.md` frontend unit name `{intent}-ui` replaced by the slug `web-ui`; `templates/construction/bolt-template.md`, `skills/construction/bolt-replan.md`, `agents/inception-agent.md` state the bolt id as `{unit-slug}-{bolt-slug}-{intent-hash}` (id format lines only).
- [x] Fix round 1: Russian comment lines added after the English ones for the comments this bolt added in `bolt-complete.cjs` and `artifact-validator.cjs`.
- [x] `vendor/specsmd/patches/ordinal-ids-cleanup.patch`, `vendor/specsmd/UPSTREAM.yaml` - produced by `aidlc-sync patch record`.

## Decisions

- **One regex for ordinal names in both scripts**: all digits, or digits followed by `-`; the pattern is `^\d+(?:-|$)`, so `2016`, `016-x` are rejected while `2fa-login` and `3d-viewer` (digits followed by a letter) are accepted, as the plan states.
- **Bolt lookup by exact directory name**: with prefix search removed, the bolt id is the directory name.
- **Single patch recorded with all thirteen files** (the ten original plus `bolt-replan.md`, `bolt-template.md`, `inception-agent.md`): `aidlc-sync verify` prints OK; the three added files are also targets of `symbolic-ids`, which precedes this patch.

## Deviations

None.

## Conflicts Raised

None.

## Green Gate

- Last green report: not produced in this phase (gate run by the orchestrator)
- Attempts in this round: 1

## Dependencies Added

None.

## Developer Notes

`git-skill-wiring-skills` patches the same skills later; this patch is limited to id text.
