---
stage: implement
bolt: git-skill-wiring-skills-87d7fac1
created: 2026-10-11T09:30:00Z
---

# Implementation Notes - git-skill-wiring

## Summary

The vendored inception, construction, operations and master skills now call the exact `aidlc-git` commands of the
real command surface, `master/project-init` has a "Commit rules" step, and `bolt-complete.cjs` runs the completion
commit and the integration of the bolt branch. The nine findings deferred by the ordinal cleanup bolt are settled in
the same files and in `CLAUDE.md`. All changes of upstream-named files are recorded as the patch `git-workflow-wiring`;
`aidlc-sync verify` exits 0 with drift 0.

## Files Changed

- [x] `.specsmd/aidlc/skills/inception/intent-create.md` - id generation and check with kind options, then `topic start`; artifacts are created in the inception worktree; the `git:` block is kept.
- [x] `.specsmd/aidlc/skills/inception/requirements.md` - commit of the inception artifacts after Checkpoint 2 (stage with `git add`, read `git diff --cached`, follow `commit.style` and `commit.language`).
- [x] `.specsmd/aidlc/skills/inception/units.md` - unit id check with `--intent`, commit step at the end of "Document Units".
- [x] `.specsmd/aidlc/skills/inception/story-create.md` - story id check with `--intent` and `--unit`, commit step 8, counter-derived story ids in the unit-brief example replaced by slugs.
- [x] `.specsmd/aidlc/skills/inception/bolt-plan.md` - `id new` and `id check` for bolts, kept check of `requires_bolts` and `enables_bolts` of existing bolts, commit step 10.
- [x] `.specsmd/aidlc/skills/inception/review.md` - after approval at Checkpoint 4: inception commit, then `integrate --stage inception`.
- [x] `.specsmd/aidlc/skills/construction/bolt-start.md` - step 6 `bolt start`, step 9 stage commit, step 10 describes the two git calls of `bolt-complete.cjs`, their exit codes, and the skip without a `git:` block.
- [x] `.specsmd/aidlc/skills/construction/bolt-replan.md` - `id new` / `id check` for new bolts, rules for keeping the branch of a split or renamed bolt, hashed example ids, old `git ls-tree` check removed.
- [x] `.specsmd/aidlc/skills/operations/build.md` - `stage start --stage operations` before the build, version tag from `release start` / `release finish`, commit-hash tag format removed.
- [x] `.specsmd/aidlc/skills/master/route-request.md` and `analyze-context.md` - sections that read the `git:` blocks or `aidlc-git status --json` and report topic branch, stage and bolt branches, worktrees, merge state; legacy for artifacts without a block.
- [x] `.specsmd/aidlc/skills/master/project-init.md` - step 7 "Commit rules": seven rules with defaults, the `config init` call, existing `memory-bank/git.yaml` kept (exit 3).
- [x] `.specsmd/aidlc/templates/construction/bolt-template.md` - example bolt and intent ids in the hashed format.
- [x] `.specsmd/aidlc/scripts/bolt-complete.cjs` - bolt id validation, story files resolved before any write, git step, `--summary` and `--last-stage` parsing.
- [x] `.specsmd/aidlc/scripts/artifact-validator.cjs` - id fixes skip names rejected by the naming rules; exit code reflects unresolved errors under `--fix`.
- [x] `CLAUDE.md` - section 3 work branch pattern with `<bolt-segment>` and a trailing intent id, hashed examples; section 4 id check calls per kind.
- [x] `vendor/specsmd/UPSTREAM.yaml` - patch entry `git-workflow-wiring` (15 targets) appended.
- [x] `vendor/specsmd/patches/git-workflow-wiring.patch` - recorded with `aidlc-sync patch record`.

## Decisions

- **Git step of `bolt-complete.cjs`**: runs only when `bolt.md` has `git.branch`; `commit` and `integrate` are both run and both exit codes are printed, even when the first fails, because the status updates are already written and the report must show both results. Exit 1 if either failed. The executable comes from `AIDLC_GIT_BIN` (default `aidlc-git`), started by `spawnSync` with an argument array and no shell; a call that cannot start counts as exit -1.
- **Bolt id validation**: kebab-case slug regex plus the existing ordinal check, executed before any path is built; this also rejects `.` and `..`.
- **Story resolution**: all story files are resolved first; any missing file gives exit 1 with no write, so the bolt stays `in-progress` and a rerun works.
- **Argument parsing**: `--last-stage` and `--summary` are read by position lookup in `process.argv`; the previous lookup by property name never worked.
- **`artifact-validator.cjs`**: an error counts as resolved only when `--fix` repaired it; fixes of story and bolt ids are skipped when the expected name is ordinal or not a slug.
- **Inception commit placement**: `review` commits and integrates after Checkpoint 4 approval, so that the integrated state is the approved one.
- **Id example for stories (`f-db342c0b9936`)**: slugs instead of counter ids (reading B).
- **Patch placement**: one new last patch records all 15 changed files, because each is already patched by earlier patches or unpatched upstream files.

## Deviations

None. The upstream-wide behavior of `updateUnitStatus` (matching by unit only) is unchanged.

## Conflicts Raised

None.

## Green Gate

- Last green report: not yet run (the gate is run by the orchestrator)
- Attempts in this round: 1

## Dependencies Added

None. `child_process` is a Node.js built-in.

## Developer Notes

- Local verification: the five `vendored-git-wiring-*` test files pass (26 tests), the full suite passes (169 files, 3222 tests), `npm run lint -w integrations/specsmd` reports no warnings, `aidlc-sync verify` exits 0, `aidlc-sync materialize --dry-run` writes nothing.
- The skill-option tests read `aidlc-git <command> --help` from the built `integrations/specsmd/dist`.
