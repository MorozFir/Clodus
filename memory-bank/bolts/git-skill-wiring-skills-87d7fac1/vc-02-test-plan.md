---
stage: test
bolt: git-skill-wiring-skills-87d7fac1
created: 2026-10-11T01:25:00Z
---

# Test Plan - git-skill-wiring

## Summary

Five test files in `integrations/specsmd/test/`, 26 tests (24 planned acceptance tests, 2 tests that cover the plan properties as case tables); no stubs and no
manual criteria. The tests read the materialized files (`.specsmd/aidlc/`, `CLAUDE.md`, `vendor/specsmd/UPSTREAM.yaml`)
and run `bolt-complete.cjs`, `artifact-validator.cjs`, `aidlc-sync verify` and `aidlc-git` as subprocesses. `bolt-complete.cjs`
runs in a temporary project with a fake `aidlc-git` executable (`AIDLC_GIT_BIN`) that records its argv as JSON and exits
with a configured code. Skill tests check the order of calls inside a skill and that every `--option` a skill names is
accepted by the real `aidlc-git <command> --help`. The `config init` defaults are read from a real `config init` run in a
temporary repository. All 26 tests fail before the change by assertion.

## Tests

- `integrations/specsmd/test/vendored-git-wiring-inception.test.ts` - intent-create, requirements, units, story-create, bolt-plan, review calls and the wiring patch; `wire-inception-skills#AC-1` to `#AC-4`.
- `integrations/specsmd/test/vendored-git-wiring-construction.test.ts` - bolt-start steps 6, 9, 10, `bolt-complete.cjs` (two calls, skip, failure), bolt-replan; `wire-construction-skills#AC-1` to `#AC-3`.
- `integrations/specsmd/test/vendored-git-wiring-ops-master.test.ts` - operations/build, master/analyze-context, master/route-request; `wire-operations-and-master-skills#AC-1`, `#AC-2`.
- `integrations/specsmd/test/vendored-git-wiring-project-init.test.ts` - project-init commit rules, commit steps of five skills, `aidlc-sync verify`; `wire-project-init-commit-rules#AC-1` to `#AC-4`.
- `integrations/specsmd/test/vendored-git-wiring-carry-over.test.ts` - the nine deferred findings (CLAUDE.md, story-create, artifact-validator, bolt-complete, bolt-template, bolt-replan, bolt-plan); `carry-over-findings#AC-1` to `#AC-9`.

Notes: the test "bolt-complete skips both calls ..." first completes a bolt with a `git:` block and expects two calls, so it fails
before the change (a bare "no calls" assertion would pass today); it then checks that a bolt without a `git:` block and a
bolt whose `git:` block has no `branch` add no calls. The `aidlc-git` option checks need `integrations/specsmd/dist` (built).

## Stubs

None. The tests compile against no production code.

## Traceability

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "wire-inception-skills#AC-1": { tests: ["integrations/specsmd/test/vendored-git-wiring-inception.test.ts::inception skills call aidlc-git > intent-create calls id new, id check and topic start in that order"] }
  "wire-inception-skills#AC-2": { tests: ["integrations/specsmd/test/vendored-git-wiring-inception.test.ts::inception skills call aidlc-git > requirements, units, story-create and bolt-plan check ids and commit at their checkpoints"] }
  "wire-inception-skills#AC-3": { tests: ["integrations/specsmd/test/vendored-git-wiring-inception.test.ts::inception skills call aidlc-git > review integrates the inception stage after Checkpoint 4"] }
  "wire-inception-skills#AC-4": { tests: ["integrations/specsmd/test/vendored-git-wiring-inception.test.ts::inception skills call aidlc-git > patch git-workflow-wiring is listed and aidlc-sync verify exits 0"] }
  "wire-construction-skills#AC-1": { tests: ["integrations/specsmd/test/vendored-git-wiring-construction.test.ts::construction skills call aidlc-git > bolt-start step 6, 9 and 10 name the aidlc-git calls"] }
  "wire-construction-skills#AC-2": { tests: ["integrations/specsmd/test/vendored-git-wiring-construction.test.ts::construction skills call aidlc-git > bolt-complete runs the completion commit and integrate and reports their exit codes", "integrations/specsmd/test/vendored-git-wiring-construction.test.ts::construction skills call aidlc-git > bolt-complete skips both calls without a git block and with a git block that has no branch", "integrations/specsmd/test/vendored-git-wiring-construction.test.ts::construction skills call aidlc-git > bolt-complete exits 1 after the status updates when a call fails"] }
  "wire-construction-skills#AC-3": { tests: ["integrations/specsmd/test/vendored-git-wiring-construction.test.ts::construction skills call aidlc-git > bolt-replan keeps the branch of a split or renamed bolt and takes new ids from id new and id check"] }
  "wire-operations-and-master-skills#AC-1": { tests: ["integrations/specsmd/test/vendored-git-wiring-ops-master.test.ts::operations and master skills call aidlc-git > build starts the operations stage and takes the version tag from release"] }
  "wire-operations-and-master-skills#AC-2": { tests: ["integrations/specsmd/test/vendored-git-wiring-ops-master.test.ts::operations and master skills call aidlc-git > analyze-context and route-request read git blocks or aidlc-git status --json"] }
  "wire-project-init-commit-rules#AC-1": { tests: ["integrations/specsmd/test/vendored-git-wiring-project-init.test.ts::project-init commit rules > project-init asks for the seven commit rules and shows each default"] }
  "wire-project-init-commit-rules#AC-2": { tests: ["integrations/specsmd/test/vendored-git-wiring-project-init.test.ts::project-init commit rules > project-init names the config init call and keeps an existing git.yaml"] }
  "wire-project-init-commit-rules#AC-3": { tests: ["integrations/specsmd/test/vendored-git-wiring-project-init.test.ts::project-init commit rules > commit steps of inception and construction skills read git diff --cached and follow commit.style and commit.language"] }
  "wire-project-init-commit-rules#AC-4": { tests: ["integrations/specsmd/test/vendored-git-wiring-project-init.test.ts::project-init commit rules > aidlc-sync verify passes with the wiring patch"] }
  "carry-over-findings#AC-1": { tests: ["integrations/specsmd/test/vendored-git-wiring-carry-over.test.ts::deferred findings of the ordinal cleanup > CLAUDE.md section 3 builds work branches with one trailing intent id"] }
  "carry-over-findings#AC-2": { tests: ["integrations/specsmd/test/vendored-git-wiring-carry-over.test.ts::deferred findings of the ordinal cleanup > story-create shows no counter-derived story id"] }
  "carry-over-findings#AC-3": { tests: ["integrations/specsmd/test/vendored-git-wiring-carry-over.test.ts::deferred findings of the ordinal cleanup > artifact-validator --fix does not write a rejected name into the id"] }
  "carry-over-findings#AC-4": { tests: ["integrations/specsmd/test/vendored-git-wiring-carry-over.test.ts::deferred findings of the ordinal cleanup > artifact-validator --fix exits non-zero while unfixable errors remain", "integrations/specsmd/test/vendored-git-wiring-carry-over.test.ts::deferred findings of the ordinal cleanup > artifact-validator --fix exits non-zero for every ordinal intent folder"] }
  "carry-over-findings#AC-5": { tests: ["integrations/specsmd/test/vendored-git-wiring-carry-over.test.ts::deferred findings of the ordinal cleanup > bolt-complete writes nothing when a story file is missing"] }
  "carry-over-findings#AC-6": { tests: ["integrations/specsmd/test/vendored-git-wiring-carry-over.test.ts::deferred findings of the ordinal cleanup > worked examples of bolt-template and bolt-replan use hashed bolt ids"] }
  "carry-over-findings#AC-7": { tests: ["integrations/specsmd/test/vendored-git-wiring-carry-over.test.ts::deferred findings of the ordinal cleanup > id check calls show kind and id options"] }
  "carry-over-findings#AC-8": { tests: ["integrations/specsmd/test/vendored-git-wiring-carry-over.test.ts::deferred findings of the ordinal cleanup > bolt-complete rejects dot-only and non-slug bolt ids", "integrations/specsmd/test/vendored-git-wiring-carry-over.test.ts::deferred findings of the ordinal cleanup > bolt-complete rejects every table id that is not a kebab-case slug"] }
  "carry-over-findings#AC-9": { tests: ["integrations/specsmd/test/vendored-git-wiring-carry-over.test.ts::deferred findings of the ordinal cleanup > bolt-plan keeps the requires_bolts and enables_bolts check"] }
properties:
  - { ref: "carry-over-findings#AC-8", test: "integrations/specsmd/test/vendored-git-wiring-carry-over.test.ts::deferred findings of the ordinal cleanup > bolt-complete rejects every table id that is not a kebab-case slug" }
  - { ref: "carry-over-findings#AC-4", test: "integrations/specsmd/test/vendored-git-wiring-carry-over.test.ts::deferred findings of the ordinal cleanup > artifact-validator --fix exits non-zero for every ordinal intent folder" }
extensions:
  "f-28143bc2e40a": { tests: ["integrations/specsmd/test/vendored-git-wiring-fix-round-1.test.ts::bolt-complete working directories of the aidlc-git calls > f-28143bc2e40a f-bb2cc428cc01 commit runs in the bolt directory and integrate in the recorded topic worktree", "integrations/specsmd/test/vendored-git-wiring-fix-round-1.test.ts::bolt-complete working directories of the aidlc-git calls > f-28143bc2e40a f-bb2cc428cc01 integrate is not called and the run fails when git.topic_worktree is not recorded", "integrations/specsmd/test/vendored-git-wiring-fix-round-1.test.ts::bolt-complete working directories of the aidlc-git calls > f-28143bc2e40a f-bb2cc428cc01 integrate is not called and the run fails when git.topic_worktree is not a directory", "integrations/specsmd/test/vendored-git-wiring-fix-round-1b.test.ts::round 1 findings on the text of the skills > f-28143bc2e40a f-bb2cc428cc01 bolt-start step 10 runs the commit in the bolt worktree and integrate in the recorded topic worktree"], epoch: 3 }
  "f-bb2cc428cc01": { tests: ["integrations/specsmd/test/vendored-git-wiring-fix-round-1.test.ts::bolt-complete working directories of the aidlc-git calls > f-28143bc2e40a f-bb2cc428cc01 commit runs in the bolt directory and integrate in the recorded topic worktree", "integrations/specsmd/test/vendored-git-wiring-fix-round-1.test.ts::bolt-complete working directories of the aidlc-git calls > f-28143bc2e40a f-bb2cc428cc01 integrate is not called and the run fails when git.topic_worktree is not recorded", "integrations/specsmd/test/vendored-git-wiring-fix-round-1.test.ts::bolt-complete working directories of the aidlc-git calls > f-28143bc2e40a f-bb2cc428cc01 integrate is not called and the run fails when git.topic_worktree is not a directory", "integrations/specsmd/test/vendored-git-wiring-fix-round-1b.test.ts::round 1 findings on the text of the skills > f-28143bc2e40a f-bb2cc428cc01 bolt-start step 10 runs the commit in the bolt worktree and integrate in the recorded topic worktree"], epoch: 3 }
  "f-61f8c3ab31ca": { tests: ["integrations/specsmd/test/vendored-git-wiring-fix-round-1b.test.ts::round 1 findings on the text of the skills > f-61f8c3ab31ca review runs integrate from the topic worktree recorded in requirements.md"], epoch: 3 }
  "f-758a5306fc8e": { tests: ["integrations/specsmd/test/vendored-git-wiring-fix-round-1b.test.ts::round 1 findings on the text of the skills > f-758a5306fc8e bolt-start step 9 skips aidlc-git commit for a bolt without a git block", "integrations/specsmd/test/vendored-git-wiring-fix-round-1b.test.ts::round 1 findings on the text of the skills > f-758a5306fc8e inception commit steps skip aidlc-git commit for an intent without a git block"], epoch: 3 }
  "f-962fe48e5358": { tests: ["integrations/specsmd/test/vendored-git-wiring-fix-round-1b.test.ts::round 1 findings on the text of the skills > f-962fe48e5358 project-init says a repeated commit-type or forbidden-pattern option replaces the whole default list"], epoch: 3 }
  "f-9a64e1265e2a": { tests: ["integrations/specsmd/test/vendored-git-wiring-fix-round-1b.test.ts::round 1 findings on the text of the skills > f-9a64e1265e2a build describes release finish as tag and MR/PR files without a merge"], epoch: 3 }
  "f-a9e84869e47d": { tests: ["integrations/specsmd/test/vendored-git-wiring-fix-round-1b.test.ts::round 1 findings on the text of the skills > f-a9e84869e47d review skips the commit step when the intent directory has nothing to commit"], epoch: 3 }
```

## Properties

- `carry-over-findings#AC-8`: For any bolt id that is not a kebab-case slug, `bolt-complete.cjs` SHALL exit non-zero and leave the bolt file unchanged - `integrations/specsmd/test/vendored-git-wiring-carry-over.test.ts::deferred findings of the ordinal cleanup > bolt-complete rejects every table id that is not a kebab-case slug`; covered by a case table: `UPPER`, `a b`, `-x`, `x-`, `1-x`, `016`, `a_b`, `a..b`, `A-b`, `x--y` (the fixed ids `.`, `..`, `Bad_Id` are in the example test); no randomized generator.
- `carry-over-findings#AC-4`: For any memory bank with an unfixable error, `artifact-validator.cjs --fix` SHALL exit non-zero - `integrations/specsmd/test/vendored-git-wiring-carry-over.test.ts::deferred findings of the ordinal cleanup > artifact-validator --fix exits non-zero for every ordinal intent folder`; covered by a case table of ordinal intent folders `0-a`, `001-a`, `016-x`, `123-name`, `99999-zz`; the other unfixable kinds (ordinal bolt folder, `bolt.story-exists`, `bolt.unit-exists`) are cases of the example test.

## Manual Criteria

None. Every criterion fails by assertion before the change.

## Extensions

- `f-28143bc2e40a` (epoch 3): bolt-complete runs aidlc-git integrate in the bolt worktree - `integrations/specsmd/test/vendored-git-wiring-fix-round-1.test.ts::bolt-complete working directories of the aidlc-git calls > f-28143bc2e40a f-bb2cc428cc01 commit runs in the bolt directory and integrate in the recorded topic worktree` ; `integrations/specsmd/test/vendored-git-wiring-fix-round-1.test.ts::bolt-complete working directories of the aidlc-git calls > f-28143bc2e40a f-bb2cc428cc01 integrate is not called and the run fails when git.topic_worktree is not recorded` ; `integrations/specsmd/test/vendored-git-wiring-fix-round-1.test.ts::bolt-complete working directories of the aidlc-git calls > f-28143bc2e40a f-bb2cc428cc01 integrate is not called and the run fails when git.topic_worktree is not a directory` ; `integrations/specsmd/test/vendored-git-wiring-fix-round-1b.test.ts::round 1 findings on the text of the skills > f-28143bc2e40a f-bb2cc428cc01 bolt-start step 10 runs the commit in the bolt worktree and integrate in the recorded topic worktree`
- `f-bb2cc428cc01` (epoch 3): same root cause as f-28143bc2e40a (commit and integrate share one working directory) - `integrations/specsmd/test/vendored-git-wiring-fix-round-1.test.ts::bolt-complete working directories of the aidlc-git calls > f-28143bc2e40a f-bb2cc428cc01 commit runs in the bolt directory and integrate in the recorded topic worktree` ; `integrations/specsmd/test/vendored-git-wiring-fix-round-1.test.ts::bolt-complete working directories of the aidlc-git calls > f-28143bc2e40a f-bb2cc428cc01 integrate is not called and the run fails when git.topic_worktree is not recorded` ; `integrations/specsmd/test/vendored-git-wiring-fix-round-1.test.ts::bolt-complete working directories of the aidlc-git calls > f-28143bc2e40a f-bb2cc428cc01 integrate is not called and the run fails when git.topic_worktree is not a directory` ; `integrations/specsmd/test/vendored-git-wiring-fix-round-1b.test.ts::round 1 findings on the text of the skills > f-28143bc2e40a f-bb2cc428cc01 bolt-start step 10 runs the commit in the bolt worktree and integrate in the recorded topic worktree`

- `f-61f8c3ab31ca` (epoch 3): review integrates the inception stage from the topic worktree - `integrations/specsmd/test/vendored-git-wiring-fix-round-1b.test.ts::round 1 findings on the text of the skills > f-61f8c3ab31ca review runs integrate from the topic worktree recorded in requirements.md`
- `f-758a5306fc8e` (epoch 3): commit steps have a branch for artifacts without a git block - `integrations/specsmd/test/vendored-git-wiring-fix-round-1b.test.ts::round 1 findings on the text of the skills > f-758a5306fc8e bolt-start step 9 skips aidlc-git commit for a bolt without a git block` ; `integrations/specsmd/test/vendored-git-wiring-fix-round-1b.test.ts::round 1 findings on the text of the skills > f-758a5306fc8e inception commit steps skip aidlc-git commit for an intent without a git block`
- `f-962fe48e5358` (epoch 3): project-init states that a repeated option replaces the default list - `integrations/specsmd/test/vendored-git-wiring-fix-round-1b.test.ts::round 1 findings on the text of the skills > f-962fe48e5358 project-init says a repeated commit-type or forbidden-pattern option replaces the whole default list`
- `f-9a64e1265e2a` (epoch 3): build.md describes release finish as tag and MR/PR files - `integrations/specsmd/test/vendored-git-wiring-fix-round-1b.test.ts::round 1 findings on the text of the skills > f-9a64e1265e2a build describes release finish as tag and MR/PR files without a merge`
- `f-a9e84869e47d` (epoch 3): review commit step has a branch for nothing to commit - `integrations/specsmd/test/vendored-git-wiring-fix-round-1b.test.ts::round 1 findings on the text of the skills > f-a9e84869e47d review skips the commit step when the intent directory has nothing to commit`
