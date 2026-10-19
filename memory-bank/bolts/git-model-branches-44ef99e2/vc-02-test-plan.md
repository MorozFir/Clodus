---
stage: test
bolt: git-model-branches-44ef99e2
created: 2026-10-19T20:30:00Z
---

# Test Plan - git-model

## Summary

11 new test files with 107 tests (3 of them property tests) cover all 61 criteria of the plan (37 AC, 24 EC); no
criterion is manual. Every new test fails against the current code on an assertion (unknown `intent start`, unknown
option `--isolated`, unknown keys `target_branch`/`bolt_branches`, kind `bolt` missing, stage branches still in use);
none fails on import, build or timeout. `stub_files` is empty: the tests drive `aidlc-git` in process through
`runGitCli`, `aidlc-gate` through `createGateCli`, the Bash guard through `checkGit`, the repository hook through
`runGitHook`, and read new config keys through `loadGitConfig` without the static type, so they load before the
implementation exists.

Shared fixtures were added to `integrations/specsmd/src/git/test-helpers.ts`: `makeTopicEnv` (topic branch `feature/x`
in the main work tree, intent block of schema `aidlc-git-state/v2`, two planned bolts), `plannedBoltMd`,
`intentRequirementsMd`, `v2IntentBlock`, `boltFileOf`, `workTreeFiles`, `headsAndWorktrees`, `runGateCli`,
`VERIFICATION_YAML`.

Conventions assumed by the tests where the stories leave a detail open (the implementer should keep them or report):
- the git provider worktree of `bolt/<bolt-id>` is `<worktree_root>/bolt-<bolt-id>` (`worktreeDirName`);
- the refused forms answer with their own message, never the framework usage error `unknown command`;
- `config init` may write `bolt_branches: when-isolated` or omit it.

## Tests

All paths below `integrations/specsmd/src/`.

- `git/commands/start-intent.test.ts` - `intent start` adoption, creation from a protected branch, refusals, idempotent
  rerun, target resolution (intent-start-on-current-branch AC-1..AC-7, EC-1..EC-6; configurable-target-branch
  AC-1..AC-4, EC-1..EC-3, EC-5); two property tests.
- `git/cli-git-model.test.ts` - `topic start`, `stage start`, `integrate --stage` refused with guidance and hidden
  from help (intent-start-on-current-branch AC-8; remove-stage-branches AC-1, AC-2, AC-7).
- `git/commands/start-target-delivery.test.ts` - `pr prepare` / `intent finish` range and MR/PR target from the intent
  (configurable-target-branch AC-5, AC-6, EC-4).
- `git/config/config-target.test.ts` - `target_branch` alias, conflict and invalid ref; `bolt_branches` default and
  invalid values for several commands (configurable-target-branch AC-7; short-bolt-branches AC-3).
- `git/commands/config-init-target.test.ts` - `config init` writes `target_branch` (configurable-target-branch AC-8).
- `git/commands/commit-topic.test.ts` - inception/operations commits on the topic branch, session bolt commits with
  `Bolt:`/`Intent:` trailers (remove-stage-branches AC-3..AC-5, EC-1..EC-4; session-bolt-on-topic AC-3).
- `git/commands/start-lifecycle.test.ts` - end-to-end intent without stage branches (remove-stage-branches AC-6); the
  exit code of `intent finish` is not asserted (plan note).
- `git/commands/start-bolt-branches.test.ts` - isolated bolts, `id check`, gate init in the bolt worktree
  (short-bolt-branches AC-1, AC-2, AC-4, AC-7, AC-8, EC-1..EC-4).
- `git/rules/branch-names-bolt.test.ts` - classifier kind `bolt` (short-bolt-branches AC-5, EC-5); property test.
- `hook/git-rules-bolt-branches.test.ts` - Bash guard and pre-commit hook on `bolt/<bolt-id>` (short-bolt-branches
  AC-6).
- `git/commands/start-session-bolt.test.ts` - session bolt on the topic branch, gate base and changed lines, refusals
  (session-bolt-on-topic AC-1, AC-2, AC-4..AC-6, EC-1..EC-4).

### Existing tests updated or removed (behaviour removed or changed by the stories)

- `git/commands/start.test.ts` - `topic start` and `stage start` cases removed (replaced by `start-intent`,
  `cli-git-model`); `bolt start` cases now use `--isolated` and `bolt/<bolt-id>` with worktree `bolt-<bolt-id>` and no
  `integrated_commit`; provider fallback (worktree-provider-orca-git AC-3, AC-4) moved from `topic start` to
  `bolt start --isolated`; ref-name cases use `target_branch` instead of `base_branch`; the intent block keeps the old
  keys to show they are still read.
- `git/commands/start-findings.test.ts` - all starts use `--isolated`, expected branch/worktree `bolt/<id>` /
  `bolt-<id>`; f-27fae6b0f7e0 moved from `topic start` to `bolt start --isolated`; f-0acd2b19546d (`stage start`
  provider keys) removed.
- `git/commands/start-signal-findings.test.ts` - f-46b5c4ed9abb moved from `topic start` to `bolt start --isolated`.
- `git/commands/provider-record-findings.test.ts` - `topic start`/`stage start` provider cases removed; the status case
  asserts the topic provider and no `inception`/`operations` entries.
- `git/commands/status.test.ts`, `status-findings.test.ts`, `status-merge-findings.test.ts`,
  `status-findings-sources.test.ts`, `status-sources.test.ts` - stage entries removed from `status` (remove-stage-branches
  technical note): stage state cases removed (f-1e46c1866d1e, f-bd6fd24f2ead, stage EC-1/EC-2 of
  status-worktree-sources), expectations changed to "no `inception`/`operations` property"; the rev-list failure case
  (status-worktree-sources AC-3) now uses the topic entry.
- `git/commands/commit.test.ts` - inception/operations commits run on the topic branch; the "inception stage without a
  recorded branch" refusal row removed; the refusal on the old inception branch names the topic branch.
- `git/commands/commit-inception.test.ts` - inception commits run in the topic worktree instead of the inception
  worktree.
- `git/commands/integrate.test.ts`, `integrate-rerun.test.ts`, `integrate-delivery-findings.test.ts`,
  `integrate-extra-findings.test.ts` - stage integration cases removed (`integrate --stage` exits 2, covered by
  `cli-git-model`); the exit-2 argument cases of integrate-work-branch EC-1 kept.
- `git/commands/integrate-findings.test.ts` - removed (all three cases integrated stages).
- `git/commands/hardening-integrate.test.ts` - deferred-findings-git-cli EC-20 (fallback search of the intent record)
  now integrates the bolt instead of the inception stage.
- `git/commands/finish.test.ts` - the two finish-intent-gate EC-4 stage refusals now assert that old stage keys no
  longer block `intent finish` (stage check removed).
- `git/cli.test.ts` - `integrate --help` no longer expects `--stage`.
- `git/config/config.test.ts` - defaults expect `target_branch: dev` and `bolt_branches: when-isolated`; the partial
  file with `base_branch: develop` expects `target_branch: develop` (alias).
- `git/commands/config-init.test.ts` - the written file has `target_branch` instead of `base_branch`;
  `bolt_branches` may be present with its default.
- `git/rules/branch-names.test.ts`, `branch-names-findings.test.ts`, `git/ids/check.test.ts`, `check-findings.test.ts`,
  `check-parse-findings.test.ts`, `check-worktrees-findings.test.ts` - the explicit `base_branch: "dev"` override in
  the `GitConfig` literals removed (the defaults supply the target), so they compile before and after the rename.

Unchanged on purpose: `project-config.test.ts` (this repository's `memory-bank/git.yaml` keeps `base_branch`, CP-A
decision 2), `hook/git-hook.test.ts` (`base_branch: 5` must still be named in the error), release/hotfix/publish tests
that set `base_branch` through the alias, `test/vendored-git-wiring-*.test.ts` and `hook/bash-rules*.test.ts`.

## Stubs

None (`stub_files` is empty).

## Traceability

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "intent-start-on-current-branch#AC-1": { tests: ["integrations/specsmd/src/git/commands/start-intent.test.ts::intent start on a branch that is not protected > intent-start-on-current-branch#AC-1 with 'an existing requirements.md without a…' adopts feature/x, leaves refs and worktrees unchanged and records only the v2 keys", "integrations/specsmd/src/git/commands/start-intent.test.ts::intent start on a branch that is not protected > intent-start-on-current-branch#AC-1 with 'no requirements.md' adopts feature/x, leaves refs and worktrees unchanged and records only the v2 keys", "integrations/specsmd/src/git/commands/start-intent.test.ts::intent start property of refusals > intent-start-on-current-branch#AC-1 property: any refused intent start (exit 2 or 3) leaves the local refs, the worktree list and the bytes of the work tree unchanged"] }
  "intent-start-on-current-branch#AC-2": { tests: ["integrations/specsmd/src/git/commands/start-intent.test.ts::intent start on a protected branch > intent-start-on-current-branch#AC-2 --type feature --name y on dev creates feature/y at the dev head, switches the current work tree to it and adds no worktree"] }
  "intent-start-on-current-branch#AC-3": { tests: ["integrations/specsmd/src/git/commands/start-intent.test.ts::intent start on a protected branch > intent-start-on-current-branch#AC-3 dev without --type and --name exits 2 naming the options and creates no branch or file"] }
  "intent-start-on-current-branch#AC-4": { tests: ["integrations/specsmd/src/git/commands/start-intent.test.ts::intent start on a branch that is not protected > intent-start-on-current-branch#AC-4 '--type' on a branch that is not protected exits 2 saying the branch is adopted and nothing is written", "integrations/specsmd/src/git/commands/start-intent.test.ts::intent start on a branch that is not protected > intent-start-on-current-branch#AC-4 '--name' on a branch that is not protected exits 2 saying the branch is adopted and nothing is written", "integrations/specsmd/src/git/commands/start-intent.test.ts::intent start on a branch that is not protected > intent-start-on-current-branch#AC-4 '--type and --name' on a branch that is not protected exits 2 saying the branch is adopted and nothing is written"] }
  "intent-start-on-current-branch#AC-5": { tests: ["integrations/specsmd/src/git/commands/start-intent.test.ts::intent start on a protected branch > intent-start-on-current-branch#AC-5 '--type release' on dev exits 2 and creates no branch or file", "integrations/specsmd/src/git/commands/start-intent.test.ts::intent start on a protected branch > intent-start-on-current-branch#AC-5 'an unknown --type' on dev exits 2 and creates no branch or file", "integrations/specsmd/src/git/commands/start-intent.test.ts::intent start on a protected branch > intent-start-on-current-branch#AC-5 'a --name with upper case and an under…' on dev exits 2 and creates no branch or file", "integrations/specsmd/src/git/commands/start-intent.test.ts::intent start on a protected branch > intent-start-on-current-branch#AC-5 'a --name with a double dash' on dev exits 2 and creates no branch or file", "integrations/specsmd/src/git/commands/start-intent.test.ts::intent start on a protected branch > intent-start-on-current-branch#AC-5 'a <type>/<name> that exists locally' on dev exits 3 and creates no branch or file", "integrations/specsmd/src/git/commands/start-intent.test.ts::intent start property of refusals > intent-start-on-current-branch#AC-1 property: any refused intent start (exit 2 or 3) leaves the local refs, the worktree list and the bytes of the work tree unchanged"] }
  "intent-start-on-current-branch#AC-6": { tests: ["integrations/specsmd/src/git/commands/start-intent.test.ts::intent start on a branch that cannot be a topic branch > intent-start-on-current-branch#AC-6 'a detached HEAD' exits 3 with the reason and the accepted forms and nothing is written", "integrations/specsmd/src/git/commands/start-intent.test.ts::intent start on a branch that cannot be a topic branch > intent-start-on-current-branch#AC-6 'a bolt branch' exits 3 with the reason and the accepted forms and nothing is written", "integrations/specsmd/src/git/commands/start-intent.test.ts::intent start on a branch that cannot be a topic branch > intent-start-on-current-branch#AC-6 'an invalid branch name' exits 3 with the reason and the accepted forms and nothing is written", "integrations/specsmd/src/git/commands/start-intent.test.ts::intent start property of refusals > intent-start-on-current-branch#AC-1 property: any refused intent start (exit 2 or 3) leaves the local refs, the worktree list and the bytes of the work tree unchanged"] }
  "intent-start-on-current-branch#AC-7": { tests: ["integrations/specsmd/src/git/commands/start-intent.test.ts::intent start of an intent that is already started > intent-start-on-current-branch#AC-7 a second run on the recorded topic branch reports already started and leaves requirements.md byte-identical; on another branch it exits 3 naming the recorded topic branch", "integrations/specsmd/src/git/commands/start-intent.test.ts::intent start of an intent that is already started > intent-start-on-current-branch#AC-7 property: a repeated intent start on the recorded topic branch leaves requirements.md byte-identical"] }
  "intent-start-on-current-branch#AC-8": { tests: ["integrations/specsmd/src/git/cli-git-model.test.ts::topic start is replaced by intent start > intent-start-on-current-branch#AC-8 topic start exits 2 naming aidlc-git intent start and creates no branch, worktree or file"] }
  "intent-start-on-current-branch#EC-1": { tests: ["integrations/specsmd/src/git/commands/start-intent.test.ts::intent start on a branch that is not protected > intent-start-on-current-branch#EC-1 uncommitted changes of the adopted branch are allowed, nothing is committed and the block is written to the work tree"] }
  "intent-start-on-current-branch#EC-2": { tests: ["integrations/specsmd/src/git/commands/start-intent.test.ts::intent start on a protected branch > intent-start-on-current-branch#EC-2 --type hotfix on dev exits 3 because hotfix branches start from main, while on main the hotfix branch is created"] }
  "intent-start-on-current-branch#EC-3": { tests: ["integrations/specsmd/src/git/commands/start-intent.test.ts::intent start on a branch that is not protected > intent-start-on-current-branch#EC-3 an old work branch as the current branch exits 3: a work branch cannot be a topic branch"] }
  "intent-start-on-current-branch#EC-4": { tests: ["integrations/specsmd/src/git/commands/start-intent.test.ts::intent start argument checks > intent-start-on-current-branch#EC-4 the intent id 'Bad_Id' exits 2 before any git call", "integrations/specsmd/src/git/commands/start-intent.test.ts::intent start argument checks > intent-start-on-current-branch#EC-4 the intent id '../x' exits 2 before any git call"] }
  "intent-start-on-current-branch#EC-5": { tests: ["integrations/specsmd/src/git/commands/start-intent.test.ts::intent start of an intent that is already started > intent-start-on-current-branch#EC-5 a second work tree whose tree holds the recorded block exits 3, a work tree on another branch without the block starts the intent"] }
  "intent-start-on-current-branch#EC-6": { tests: ["integrations/specsmd/src/git/commands/start-intent.test.ts::intent start on a branch that is not protected > intent-start-on-current-branch#EC-6 a requirements.md that is a symbolic link is refused with exit 3 and nothing is written"] }
  "configurable-target-branch#AC-1": { tests: ["integrations/specsmd/src/git/commands/start-intent.test.ts::the target branch of intent start > configurable-target-branch#AC-1 without target_branch and base_branch in git.yaml the recorded target_branch is dev"] }
  "configurable-target-branch#AC-2": { tests: ["integrations/specsmd/src/git/commands/start-intent.test.ts::the target branch of intent start > configurable-target-branch#AC-2 target_branch main of git.yaml is recorded, and --target feature/other overrides it"] }
  "configurable-target-branch#AC-3": { tests: ["integrations/specsmd/src/git/commands/start-intent.test.ts::the target branch of intent start > configurable-target-branch#AC-3 '--target feature/x' on feature/x exits 3: target branch equals the topic branch", "integrations/specsmd/src/git/commands/start-intent.test.ts::the target branch of intent start > configurable-target-branch#AC-3 'target_branch feature/x in git.yaml' on feature/x exits 3: target branch equals the topic branch"] }
  "configurable-target-branch#AC-4": { tests: ["integrations/specsmd/src/git/commands/start-intent.test.ts::the target branch of intent start > configurable-target-branch#AC-4 '--target feature/ghost' that exists neither locally nor on the remote exits 3 naming it", "integrations/specsmd/src/git/commands/start-intent.test.ts::the target branch of intent start > configurable-target-branch#AC-4 'target_branch feature/ghost in git.ya…' that exists neither locally nor on the remote exits 3 naming it"] }
  "configurable-target-branch#AC-5": { tests: ["integrations/specsmd/src/git/commands/start-target-delivery.test.ts::the target branch of the intent decides the range and the MR/PR target > configurable-target-branch#AC-5 'pr prepare' uses origin/feature/other..HEAD, names feature/other as the target and does not read origin/dev", "integrations/specsmd/src/git/commands/start-target-delivery.test.ts::the target branch of the intent decides the range and the MR/PR target > configurable-target-branch#AC-5 'intent finish' uses origin/feature/other..HEAD, names feature/other as the target and does not read origin/dev"] }
  "configurable-target-branch#AC-6": { tests: ["integrations/specsmd/src/git/commands/start-target-delivery.test.ts::the target branch of the intent decides the range and the MR/PR target > configurable-target-branch#AC-6 'pr prepare' of an intent without target_branch uses the project target_branch", "integrations/specsmd/src/git/commands/start-target-delivery.test.ts::the target branch of the intent decides the range and the MR/PR target > configurable-target-branch#AC-6 'intent finish' of an intent without target_branch uses the project target_branch"] }
  "configurable-target-branch#AC-7": { tests: ["integrations/specsmd/src/git/config/config-target.test.ts::target_branch and its alias base_branch > configurable-target-branch#AC-7 a git.yaml with only base_branch gives target_branch with the same value", "integrations/specsmd/src/git/config/config-target.test.ts::target_branch and its alias base_branch > configurable-target-branch#AC-7 base_branch and target_branch with different values exit 7 naming the key", "integrations/specsmd/src/git/config/config-target.test.ts::target_branch and its alias base_branch > configurable-target-branch#AC-7 a target_branch with 'a leading dash' exits 7 naming the key", "integrations/specsmd/src/git/config/config-target.test.ts::target_branch and its alias base_branch > configurable-target-branch#AC-7 a target_branch with 'a space' exits 7 naming the key", "integrations/specsmd/src/git/config/config-target.test.ts::target_branch and its alias base_branch > configurable-target-branch#AC-7 a target_branch with 'a colon' exits 7 naming the key", "integrations/specsmd/src/git/config/config-target.test.ts::target_branch and its alias base_branch > configurable-target-branch#AC-7 a target_branch with 'a double dot' that git refuses exits 7 naming the key in bolt start", "integrations/specsmd/src/git/config/config-target.test.ts::target_branch and its alias base_branch > configurable-target-branch#AC-7 a target_branch with 'a trailing slash' that git refuses exits 7 naming the key in bolt start", "integrations/specsmd/src/git/config/config-target.test.ts::target_branch and its alias base_branch > configurable-target-branch#AC-7 a target_branch with 'a .lock suffix' that git refuses exits 7 naming the key in bolt start"] }
  "configurable-target-branch#AC-8": { tests: ["integrations/specsmd/src/git/commands/config-init-target.test.ts::config init and the target branch > configurable-target-branch#AC-8 a new git.yaml holds target_branch dev and no base_branch"] }
  "configurable-target-branch#EC-1": { tests: ["integrations/specsmd/src/git/commands/start-intent.test.ts::the target branch of intent start > configurable-target-branch#EC-1 --target main, a protected branch other than the default, is accepted"] }
  "configurable-target-branch#EC-2": { tests: ["integrations/specsmd/src/git/commands/start-intent.test.ts::the target branch of intent start > configurable-target-branch#EC-2 --target bolt/<bolt-id> exits 3: a bolt branch cannot be a target"] }
  "configurable-target-branch#EC-3": { tests: ["integrations/specsmd/src/git/commands/start-intent.test.ts::the target branch of intent start > configurable-target-branch#EC-3 --target that exists only on the remote is accepted and no local branch is created for it"] }
  "configurable-target-branch#EC-4": { tests: ["integrations/specsmd/src/git/commands/start-target-delivery.test.ts::the target branch of the intent decides the range and the MR/PR target > configurable-target-branch#EC-4 'pr prepare' exits 3 naming origin/<target> when the target branch was deleted after the start", "integrations/specsmd/src/git/commands/start-target-delivery.test.ts::the target branch of the intent decides the range and the MR/PR target > configurable-target-branch#EC-4 'intent finish' exits 3 naming origin/<target> when the target branch was deleted after the start"] }
  "configurable-target-branch#EC-5": { tests: ["integrations/specsmd/src/git/commands/start-intent.test.ts::the target branch of intent start > configurable-target-branch#EC-5 --target with 'a leading dash' exits 2 and nothing is written", "integrations/specsmd/src/git/commands/start-intent.test.ts::the target branch of intent start > configurable-target-branch#EC-5 --target with 'a double dot' exits 2 and nothing is written"] }
  "remove-stage-branches#AC-1": { tests: ["integrations/specsmd/src/git/cli-git-model.test.ts::stage branches no longer exist > remove-stage-branches#AC-1 stage start with '--stage inception' exits 2 naming the stage commit on the topic branch and creates nothing", "integrations/specsmd/src/git/cli-git-model.test.ts::stage branches no longer exist > remove-stage-branches#AC-1 stage start with '--stage operations' exits 2 naming the stage commit on the topic branch and creates nothing", "integrations/specsmd/src/git/cli-git-model.test.ts::stage branches no longer exist > remove-stage-branches#AC-1 stage start with 'no option' exits 2 naming the stage commit on the topic branch and creates nothing", "integrations/specsmd/src/git/cli-git-model.test.ts::stage branches no longer exist > remove-stage-branches#AC-1 stage start with '--stage construction' exits 2 naming the stage commit on the topic branch and creates nothing"] }
  "remove-stage-branches#AC-2": { tests: ["integrations/specsmd/src/git/cli-git-model.test.ts::stage branches no longer exist > remove-stage-branches#AC-2 integrate --stage 'inception' exits 2 with the same guidance and nothing is merged", "integrations/specsmd/src/git/cli-git-model.test.ts::stage branches no longer exist > remove-stage-branches#AC-2 integrate --stage 'operations' exits 2 with the same guidance and nothing is merged", "integrations/specsmd/src/git/cli-git-model.test.ts::stage branches no longer exist > remove-stage-branches#AC-2 integrate --stage 'inception together with --bolt' exits 2 with the same guidance and nothing is merged"] }
  "remove-stage-branches#AC-3": { tests: ["integrations/specsmd/src/git/commands/commit-topic.test.ts::inception and operations commits on the topic branch > remove-stage-branches#AC-3 commit --stage inception on the topic branch commits exactly the intent directory and the bolt.md files of the intent's bolts"] }
  "remove-stage-branches#AC-4": { tests: ["integrations/specsmd/src/git/commands/commit-topic.test.ts::inception and operations commits on the topic branch > remove-stage-branches#AC-4 commit --stage operations on the topic branch commits only paths under the intent directory"] }
  "remove-stage-branches#AC-5": { tests: ["integrations/specsmd/src/git/commands/commit-topic.test.ts::inception and operations commits on the topic branch > remove-stage-branches#AC-5 commit --stage inception on a branch other than the recorded topic branch exits 3 naming the topic branch and commits nothing", "integrations/specsmd/src/git/commands/commit-topic.test.ts::inception and operations commits on the topic branch > remove-stage-branches#AC-5 commit --stage operations on a branch other than the recorded topic branch exits 3 naming the topic branch and commits nothing"] }
  "remove-stage-branches#AC-6": { tests: ["integrations/specsmd/src/git/commands/start-lifecycle.test.ts::an intent without stage branches > remove-stage-branches#AC-6 intent start, inception commit, session bolt, operations commit and intent finish leave only main, dev and the topic branch and no stage keys"] }
  "remove-stage-branches#AC-7": { tests: ["integrations/specsmd/src/git/cli-git-model.test.ts::help of the removed forms > remove-stage-branches#AC-7 aidlc-git --help lists neither stage start nor integrate --stage"] }
  "remove-stage-branches#EC-1": { tests: ["integrations/specsmd/src/git/commands/commit-topic.test.ts::inception and operations commits on the topic branch > remove-stage-branches#EC-1 an inception commit leaves the changed bolt.md of another intent's bolt unstaged and names it in a warning"] }
  "remove-stage-branches#EC-2": { tests: ["integrations/specsmd/src/git/commands/commit-topic.test.ts::inception and operations commits on the topic branch > remove-stage-branches#EC-2 commit --stage inception without changes in the stage paths exits 3 with nothing to commit in the stage paths"] }
  "remove-stage-branches#EC-3": { tests: ["integrations/specsmd/src/git/commands/commit-topic.test.ts::inception and operations commits on the topic branch > remove-stage-branches#EC-3 an intent block that still holds inception_branch commits the inception stage on the topic branch and ignores the old keys"] }
  "remove-stage-branches#EC-4": { tests: ["integrations/specsmd/src/git/commands/commit-topic.test.ts::inception and operations commits on the topic branch > remove-stage-branches#EC-4 commit --stage construction without --bolt exits 2 while an intent stage without --bolt is committed on the topic branch"] }
  "short-bolt-branches#AC-1": { tests: ["integrations/specsmd/src/git/commands/start-bolt-branches.test.ts::bolt start --isolated > short-bolt-branches#AC-1 creates bolt/<bolt-id> at the topic tip with a git provider worktree and records the v2 block without integrated_commit", "integrations/specsmd/src/git/commands/start-bolt-branches.test.ts::bolt start --isolated > short-bolt-branches#AC-1 with the Orca provider the worktree of bolt/<bolt-id> is created through Orca"] }
  "short-bolt-branches#AC-2": { tests: ["integrations/specsmd/src/git/commands/start-bolt-branches.test.ts::bolt start --isolated > short-bolt-branches#AC-2 with bolt_branches always a bolt start without --isolated gives the isolated result"] }
  "short-bolt-branches#AC-3": { tests: ["integrations/specsmd/src/git/config/config-target.test.ts::bolt_branches > short-bolt-branches#AC-3 without bolt_branches the value is when-isolated and both allowed values are read as written", "integrations/specsmd/src/git/config/config-target.test.ts::bolt_branches > short-bolt-branches#AC-3 bolt_branches 'sometimes' makes 'status' exit 7 naming the key", "integrations/specsmd/src/git/config/config-target.test.ts::bolt_branches > short-bolt-branches#AC-3 bolt_branches 'sometimes' makes 'id check' exit 7 naming the key", "integrations/specsmd/src/git/config/config-target.test.ts::bolt_branches > short-bolt-branches#AC-3 bolt_branches 'sometimes' makes 'bolt start' exit 7 naming the key", "integrations/specsmd/src/git/config/config-target.test.ts::bolt_branches > short-bolt-branches#AC-3 bolt_branches 'sometimes' makes 'commit' exit 7 naming the key", "integrations/specsmd/src/git/config/config-target.test.ts::bolt_branches > short-bolt-branches#AC-3 bolt_branches 'sometimes' makes 'pr prepare' exit 7 naming the key", "integrations/specsmd/src/git/config/config-target.test.ts::bolt_branches > short-bolt-branches#AC-3 bolt_branches 'true' makes 'status' exit 7 naming the key", "integrations/specsmd/src/git/config/config-target.test.ts::bolt_branches > short-bolt-branches#AC-3 bolt_branches 'true' makes 'id check' exit 7 naming the key", "integrations/specsmd/src/git/config/config-target.test.ts::bolt_branches > short-bolt-branches#AC-3 bolt_branches 'true' makes 'bolt start' exit 7 naming the key", "integrations/specsmd/src/git/config/config-target.test.ts::bolt_branches > short-bolt-branches#AC-3 bolt_branches 'true' makes 'commit' exit 7 naming the key", "integrations/specsmd/src/git/config/config-target.test.ts::bolt_branches > short-bolt-branches#AC-3 bolt_branches 'true' makes 'pr prepare' exit 7 naming the key"] }
  "short-bolt-branches#AC-4": { tests: ["integrations/specsmd/src/git/commands/start-bolt-branches.test.ts::bolt start --isolated > short-bolt-branches#AC-4 a second start of a bolt whose branch exists exits 3 already started naming the branch and the worktree and creates nothing"] }
  "short-bolt-branches#AC-5": { tests: ["integrations/specsmd/src/git/rules/branch-names-bolt.test.ts::classifyBranchName and bolt branches > short-bolt-branches#AC-5 bolt/<valid-bolt-id> is kind bolt, malformed bolt names are invalid and an old work name is still work", "integrations/specsmd/src/git/rules/branch-names-bolt.test.ts::classifyBranchName and bolt branches > short-bolt-branches#AC-5 property: bolt/<s> is kind bolt exactly when s is a kebab-case id without -- and /, otherwise invalid"] }
  "short-bolt-branches#AC-6": { tests: ["integrations/specsmd/src/hook/git-rules-bolt-branches.test.ts::the Bash guard and bolt branches > short-bolt-branches#AC-6 git switch -c bolt/<valid-bolt-id> is allowed by the branch-name rule", "integrations/specsmd/src/hook/git-rules-bolt-branches.test.ts::the Bash guard and bolt branches > short-bolt-branches#AC-6 git switch -c bolt/Bad_Id is denied and the message lists bolt/<bolt-id> among the expected names", "integrations/specsmd/src/hook/git-rules-bolt-branches.test.ts::the repository git hooks and bolt branches > short-bolt-branches#AC-6 the pre-commit branch check accepts a commit on bolt/<valid-bolt-id>"] }
  "short-bolt-branches#AC-7": { tests: ["integrations/specsmd/src/git/commands/start-bolt-branches.test.ts::id check and gate init of an isolated bolt > short-bolt-branches#AC-7 id check reports a bolt taken by its branch bolt/<bolt-id> built from the id and leaves other ids free"] }
  "short-bolt-branches#AC-8": { tests: ["integrations/specsmd/src/git/commands/start-bolt-branches.test.ts::id check and gate init of an isolated bolt > short-bolt-branches#AC-8 aidlc-gate init in the isolated worktree succeeds with the recorded base_commit as the loop base"] }
  "short-bolt-branches#EC-1": { tests: ["integrations/specsmd/src/git/commands/start-bolt-branches.test.ts::bolt start --isolated > short-bolt-branches#EC-1 a bolt/<bolt-id> longer than name_max_length exits 3 naming the bolt id and creates nothing"] }
  "short-bolt-branches#EC-2": { tests: ["integrations/specsmd/src/git/commands/start-bolt-branches.test.ts::bolt start --isolated > short-bolt-branches#EC-2 an existing worktree path of the git provider exits 3 and the branch is not created"] }
  "short-bolt-branches#EC-3": { tests: ["integrations/specsmd/src/git/commands/start-bolt-branches.test.ts::bolt start --isolated > short-bolt-branches#EC-3 a legacy bolt id without a hash is accepted and gets bolt/<legacy-id>"] }
  "short-bolt-branches#EC-4": { tests: ["integrations/specsmd/src/git/commands/start-bolt-branches.test.ts::bolt start --isolated > short-bolt-branches#EC-4 --isolated with bolt_branches always gives the same result without a warning"] }
  "short-bolt-branches#EC-5": { tests: ["integrations/specsmd/src/git/rules/branch-names-bolt.test.ts::classifyBranchName and bolt branches > short-bolt-branches#EC-5 a branch named bolt without a slash is invalid while bolt/<id> is a bolt branch"] }
  "session-bolt-on-topic#AC-1": { tests: ["integrations/specsmd/src/git/commands/start-session-bolt.test.ts::bolt start of a session bolt > session-bolt-on-topic#AC-1 without --isolated the bolt runs on the topic branch: refs and worktrees unchanged and the v2 block of a session bolt in the topic work tree"] }
  "session-bolt-on-topic#AC-2": { tests: ["integrations/specsmd/src/git/commands/start-session-bolt.test.ts::bolt start of a session bolt > session-bolt-on-topic#AC-2 aidlc-gate init in the topic worktree takes the recorded base_commit and the changed lines of later topic commits are those of base_commit..HEAD"] }
  "session-bolt-on-topic#AC-3": { tests: ["integrations/specsmd/src/git/commands/commit-topic.test.ts::commits of a session bolt on the topic branch > session-bolt-on-topic#AC-3 the stages of a session bolt are committed on the topic branch and the complete commit ends with the trailers Bolt and Intent"] }
  "session-bolt-on-topic#AC-4": { tests: ["integrations/specsmd/src/git/commands/start-session-bolt.test.ts::bolt start of a session bolt > session-bolt-on-topic#AC-4 a work tree on a branch other than the topic branch exits 3 naming --isolated and the topic worktree and writes nothing"] }
  "session-bolt-on-topic#AC-5": { tests: ["integrations/specsmd/src/git/commands/start-session-bolt.test.ts::bolt start of a session bolt > session-bolt-on-topic#AC-5 an active session bolt of the intent 'committed on the topic branch' refuses another session bolt with exit 3 naming it and suggesting --isolated", "integrations/specsmd/src/git/commands/start-session-bolt.test.ts::bolt start of a session bolt > session-bolt-on-topic#AC-5 an active session bolt of the intent 'uncommitted in the topic work tree' refuses another session bolt with exit 3 naming it and suggesting --isolated"] }
  "session-bolt-on-topic#AC-6": { tests: ["integrations/specsmd/src/git/commands/start-session-bolt.test.ts::bolt start of a session bolt > session-bolt-on-topic#AC-6 a second start of a started session bolt exits 3 already started and the block is unchanged"] }
  "session-bolt-on-topic#EC-1": { tests: ["integrations/specsmd/src/git/commands/start-session-bolt.test.ts::bolt start of a session bolt > session-bolt-on-topic#EC-1 uncommitted changes of the topic work tree are allowed and base_commit is the committed HEAD"] }
  "session-bolt-on-topic#EC-2": { tests: ["integrations/specsmd/src/git/commands/start-session-bolt.test.ts::bolt start of a session bolt > session-bolt-on-topic#EC-2 an isolated bolt of the same intent can start while a session bolt runs"] }
  "session-bolt-on-topic#EC-3": { tests: ["integrations/specsmd/src/git/commands/start-session-bolt.test.ts::bolt start of a session bolt > session-bolt-on-topic#EC-3 a session bolt whose requires_bolts are not integrated exits 3 like an isolated bolt and writes nothing"] }
  "session-bolt-on-topic#EC-4": { tests: ["integrations/specsmd/src/git/commands/start-session-bolt.test.ts::bolt start of a session bolt > session-bolt-on-topic#EC-4 bolt_branches always without --isolated takes the isolated path and never writes a session block"] }
properties:
  - { ref: "intent-start-on-current-branch#AC-7", test: "integrations/specsmd/src/git/commands/start-intent.test.ts::intent start of an intent that is already started > intent-start-on-current-branch#AC-7 property: a repeated intent start on the recorded topic branch leaves requirements.md byte-identical" }
  - { ref: "intent-start-on-current-branch#AC-1", test: "integrations/specsmd/src/git/commands/start-intent.test.ts::intent start property of refusals > intent-start-on-current-branch#AC-1 property: any refused intent start (exit 2 or 3) leaves the local refs, the worktree list and the bytes of the work tree unchanged" }
  - { ref: "short-bolt-branches#AC-5", test: "integrations/specsmd/src/git/rules/branch-names-bolt.test.ts::classifyBranchName and bolt branches > short-bolt-branches#AC-5 property: bolt/<s> is kind bolt exactly when s is a kebab-case id without -- and /, otherwise invalid" }
extensions: {}
```

## Properties

- `short-bolt-branches#AC-5`: for any string `s`, `classifyBranchName("bolt/" + s)` is `bolt` exactly when `s` is a
  kebab-case id without `--` and `/`, otherwise `invalid` - `integrations/specsmd/src/git/rules/branch-names-bolt.test.ts::classifyBranchName and bolt branches > short-bolt-branches#AC-5 property: bolt/<s> is kind bolt exactly when s is a kebab-case id without -- and /, otherwise invalid`;
  generator: kebab ids, kebab ids with `--x`, `/x`, upper-cased, arbitrary strings up to 12 characters.
- `intent-start-on-current-branch#AC-1` (also AC-5, AC-6): any refused `intent start` (exit 2 or 3) leaves local refs,
  worktree list and work tree bytes unchanged - `integrations/specsmd/src/git/commands/start-intent.test.ts::intent start property of refusals > intent-start-on-current-branch#AC-1 property: any refused intent start (exit 2 or 3) leaves the local refs, the worktree list and the bytes of the work tree unchanged`;
  generator: protected branch without options, detached HEAD, invalid type, non-kebab and double-dash names, an
  existing `<type>/<name>`, `--name` on an adopted branch, invalid and `bolt/<id>` current branches.
- `intent-start-on-current-branch#AC-7`: a repeated `intent start` on the recorded topic branch leaves
  `requirements.md` byte-identical - `integrations/specsmd/src/git/commands/start-intent.test.ts::intent start of an intent that is already started > intent-start-on-current-branch#AC-7 property: a repeated intent start on the recorded topic branch leaves requirements.md byte-identical`;
  generator: topic name, target, phase, body lines, committed or uncommitted file.

## Manual Criteria

None.

## Extensions

None yet.

### Amendments

- `integrations/specsmd/test/vendored-git-wiring-inception.test.ts::inception skills call aidlc-git > review integrates the inception stage after Checkpoint 4`
  (conflict `c-1a0d0a77ee26`, resolved test-wrong): removed the assertion
  `expectAccepted(callsOf(text, "integrate"), ["integrate"], "review")`. It checked that `integrate` accepts the
  options of the review skill's `integrate --stage inception` call, a form removed by story remove-stage-branches and
  hidden from `integrate --help` by locked test remove-stage-branches#AC-7. The skill text is rewritten by bolt
  methodology-docs-skills. All other assertions of the test are unchanged.
