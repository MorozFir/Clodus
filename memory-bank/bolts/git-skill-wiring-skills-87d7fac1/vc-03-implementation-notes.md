---
stage: implement
bolt: git-skill-wiring-skills-87d7fac1
created: 2026-10-11T01:49:00Z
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

- **Git step of `bolt-complete.cjs`**: runs only when `bolt.md` has `git.branch`; `commit` runs in the bolt worktree and `integrate` in the topic worktree recorded as `git.topic_worktree`; when the commit fails or story updates had errors, `integrate` is skipped and printed as skipped, together with the retry commands. Both exit codes are printed. Exit 1 if either failed or was skipped (fix round 1). The executable comes from `AIDLC_GIT_BIN` (default `aidlc-git`), started by `spawnSync` with an argument array and no shell; a call that cannot start counts as exit -1.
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

c-6780cfd0ece5 (fix round 1): see the Fix Round 1 section; resolved as test-wrong.

## Fix Round 1

- `bolt-complete.cjs`: `commit` runs in the start directory (the bolt worktree); `integrate` runs in `git.topic_worktree` read from the intent's `requirements.md`. A missing or non-directory value prints the key name, skips `integrate` and exits 1 (f-28143bc2e40a, f-bb2cc428cc01). `integrate` is skipped and reported when the completion commit failed (f-d9d077f6ab67); the git step is skipped when story updates had errors (f-b375b2b8f305); the validated folder id is passed to `aidlc-git` instead of the frontmatter id (f-e465ef5b8f12); an option followed by another flag or by nothing exits 1 (f-968662b450a3); a failed git step prints the exact retry commands (f-7cc1606960d0).
- `bolt-start.md`: step 9 skips `aidlc-git commit` for a bolt without a `git:` block (f-758a5306fc8e); step 10 documents the working directories, the skip rules and the retry commands.
- `requirements.md`, `units.md`, `story-create.md`, `bolt-plan.md`, `review.md`: the inception commit is skipped for an intent without a `git:` block. `bolt-plan.md` step 10 also commits `memory-bank/bolts` with a plain `git add` and `git commit -F` (Conventional Commit `docs(<intent-id>): plan bolts of unit <unit-slug>`) until the CLI covers bolt directories in the inception stage commit (f-27b9620de452).
- `review.md`: `integrate --stage inception` runs from `git.topic_worktree`, not the inception worktree (f-61f8c3ab31ca); the commit is skipped when there is nothing to commit (f-a9e84869e47d).
- `project-init.md`: states that a repeated `--commit-type` or `--forbidden-pattern` replaces the whole default list (f-962fe48e5358).
- `build.md`: `release finish` is described as tag plus MR/PR files without a merge (f-9a64e1265e2a).
- Conflict c-6780cfd0ece5 (construction fixtures lacked `git.topic_worktree`) was resolved as test-wrong; the fixtures were amended by the test author.
- The patch `git-workflow-wiring` was re-recorded; `aidlc-sync verify` exits 0. Full suite: 171 files, 3232 tests pass; lint clean.

## Green Gate

- Last green report: not yet run (the gate is run by the orchestrator)
- Attempts in this round: 1

## Dependencies Added

None. `child_process` is a Node.js built-in.

## Developer Notes

- Local verification: the five `vendored-git-wiring-*` test files pass (26 tests), the full suite passes (169 files, 3222 tests), `npm run lint -w integrations/specsmd` reports no warnings, `aidlc-sync verify` exits 0, `aidlc-sync materialize --dry-run` writes nothing.
- The skill-option tests read `aidlc-git <command> --help` from the built `integrations/specsmd/dist`.
