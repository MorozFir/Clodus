---
stage: test
bolt: git-model-integration-44ef99e2
created: 2026-10-20T00:00:00Z
---

# Test Plan - git-model

## Summary

Ten new test files hold 92 planned criterion tests and 5 property tests (13 property links) for the 50 criteria of the
four stories; no criterion is manual. Command behaviour (`integrate`, `integrate --continue`, `sync`, `status`,
`intent finish`, `bolt start`) is driven in process through `runGitCli` on temporary repositories with a bare remote,
bolts started by `aidlc-git bolt start` (isolated and session) and `FakeOrca`; the shared lookup `integrationOf` is unit
tested on commits crafted with real git. The fixtures of the git model integration live in
`integrations/specsmd/src/git/test-helpers.ts` (`completeIsolatedBolt`, `commitSessionBolt`, `trailerMerge`,
`verifyStateJson`, `firstParentCount`, `trailersOf`, `mergeHeadOf`, `boltRefs`, `dropCommitObject`).

Existing tests that asserted the removed behaviour (record commit, `integrated_commit` / `bolt-integrated` written by
`integrate`, `record_commit` / `integrated_commit` result fields, branch classification parts, name-parsed bolts in
`status` and `intent finish`) were updated or removed (see "Updated existing tests"); they are not planned tests and are
checked by the green run. Old-form branches and blocks stay integrable (CP3 decision 12): the `makeWorkEnv` integrate
tests with `<topic>--construction--<segment>--<intent>` branches and `integrated_commit: null` leftovers are kept.

## Tests

- `integrations/specsmd/src/git/commands/integrate-single-merge.test.ts` - single-merge-integration AC-1..AC-8, EC-1,
  EC-2, EC-5; f-0336f767e732 (record only in the bolt worktree and also in the topic tree); AC-5 through an Orca double
  whose first removal fails; refusal property (AC-6, AC-7, EC-3, EC-4, integration-conflict-on-topic AC-1);
  first-parent property (AC-1, integration-conflict-on-topic AC-3).
- `integrations/specsmd/src/git/commands/integrate-continue.test.ts` - integration-conflict-on-topic AC-2..AC-6,
  EC-1..EC-4; refusal property of `--continue` (AC-4).
- `integrations/specsmd/src/git/commands/sync.test.ts` - upstream-sync-policy AC-1..AC-7, AC-9, EC-1..EC-5; refusal
  property (AC-3..AC-6).
- `integrations/specsmd/src/hook/git-rules-bolt-merge.test.ts` - upstream-sync-policy AC-8 (`git merge <ref>` and
  `git pull` denied on a `bolt/<bolt-id>` branch).
- `integrations/specsmd/src/git/state/integration.test.ts` - integration-state-from-git AC-3, AC-4, EC-1..EC-5 on
  `integrationOf`; property of AC-3.
- `integrations/specsmd/src/git/commands/start-dependency-git.test.ts` - integration-state-from-git AC-1, AC-2, AC-4
  for `bolt start` (CP3 decision 7: the completion commit of a session bolt counts).
- `integrations/specsmd/src/git/commands/status-git-state.test.ts` - integration-state-from-git AC-2, AC-5, EC-5 for
  `status` (five-bolt fixture of AC-5).
- `integrations/specsmd/src/git/commands/finish-git-state.test.ts` - integration-state-from-git AC-2, AC-6, AC-7 for
  `intent finish`; f-dd5044302d9f (a recorded unmerged `bolt/<bolt-id>` is a failure of check `branch`).
- `integrations/specsmd/src/git/rules/branch-names-classification.test.ts` - integration-state-from-git AC-8 (runtime
  check; the `typecheck` step of the green gate checks the type).
- `integrations/specsmd/src/git/commands/start-session-unparsable-record.test.ts` - f-a57d6bff14e3, outside the red set.

## Stubs

- `integrations/specsmd/src/git/state/integration.ts` - `integrationOf(root, bolt, intent, topic): Promise<Integration
  | null>` with `Integration = { commit, merge }`; rejects with `NotImplementedError`. A failed history walk is to be a
  `RefusalError` (exit 3).
- `integrations/specsmd/src/git/state/verify-loop.ts` - `activeVerifyLoops(root, intent): Promise<ActiveVerifyLoop[]>`
  with `ActiveVerifyLoop = { bolt, phase, source }`; rejects with `NotImplementedError`. No test imports it; `sync` and
  `integrate` are tested through the CLI.

## Traceability

The gates read exactly one fenced block with the info string `yaml aidlc-traceability` from this file, so keep a
single block and keep its keys unchanged. Test ids are `<file>::<full test name>`.

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "single-merge-integration#AC-1": { tests: ["integrations/specsmd/src/git/commands/integrate-single-merge.test.ts::integration of an isolated bolt > single-merge-integration#AC-1 f-0336f767e732 with the bolt record 'only in the bolt worktree' integrate exits 0 and adds exactly one first-parent commit whose second parent is the former bolt tip", "integrations/specsmd/src/git/commands/integrate-single-merge.test.ts::integration of an isolated bolt > single-merge-integration#AC-1 f-0336f767e732 with the bolt record 'also in the topic tree' integrate exits 0 and adds exactly one first-parent commit whose second parent is the former bolt tip"] }
  "single-merge-integration#AC-2": { tests: ["integrations/specsmd/src/git/commands/integrate-single-merge.test.ts::integration of an isolated bolt > single-merge-integration#AC-2 the merge commit has the subject merge(<intent-id>): integrate bolt <bolt-id> and exactly the trailers Bolt and Intent"] }
  "single-merge-integration#AC-3": { tests: ["integrations/specsmd/src/git/commands/integrate-single-merge.test.ts::integration of an isolated bolt > single-merge-integration#AC-3 after the integration the topic worktree is clean, bolt.md at the topic tip has no integrated_commit and no bolt-integrated row exists"] }
  "single-merge-integration#AC-4": { tests: ["integrations/specsmd/src/git/commands/integrate-single-merge.test.ts::integration of an isolated bolt > single-merge-integration#AC-4 with the 'git' provider the bolt worktree is removed through it, bolt/<bolt-id> is deleted and the result has merge_commit and removed true without record_commit or integrated_commit", "integrations/specsmd/src/git/commands/integrate-single-merge.test.ts::integration of an isolated bolt > single-merge-integration#AC-4 with the 'orca' provider the bolt worktree is removed through it, bolt/<bolt-id> is deleted and the result has merge_commit and removed true without record_commit or integrated_commit"] }
  "single-merge-integration#AC-5": { tests: ["integrations/specsmd/src/git/commands/integrate-single-merge.test.ts::integration of an isolated bolt > single-merge-integration#AC-5 after a removal that fails behind the merge a rerun finds the trailer merge, adds no commit, finishes the removal and exits 0"] }
  "single-merge-integration#AC-6": { tests: [] }
  "single-merge-integration#AC-7": { tests: ["integrations/specsmd/src/git/commands/integrate-single-merge.test.ts::integration and the verify loop > single-merge-integration#AC-7 a verify loop phase other than complete or aborted in 'the bolt worktree' exits 3 naming the bolt and its phase and nothing is merged", "integrations/specsmd/src/git/commands/integrate-single-merge.test.ts::integration and the verify loop > single-merge-integration#AC-7 a verify loop phase other than complete or aborted in 'the topic worktree' exits 3 naming the bolt and its phase and nothing is merged", "integrations/specsmd/src/git/commands/integrate-single-merge.test.ts::integration and the verify loop > single-merge-integration#AC-7 a verify loop phase other than complete or aborted in 'a session bolt of the same intent on …' exits 3 naming the bolt and its phase and nothing is merged"] }
  "single-merge-integration#AC-8": { tests: ["integrations/specsmd/src/git/commands/integrate-single-merge.test.ts::integration of a session bolt > single-merge-integration#AC-8 a complete session bolt exits 0 with mode session and merge_commit null and the topic HEAD unchanged", "integrations/specsmd/src/git/commands/integrate-single-merge.test.ts::integration of a session bolt > single-merge-integration#AC-8 a session bolt with another status exits 3 saying the bolt is not complete and the topic HEAD is unchanged"] }
  "single-merge-integration#EC-1": { tests: ["integrations/specsmd/src/git/commands/integrate-single-merge.test.ts::integration edge cases > single-merge-integration#EC-1 a bolt branch that is already an ancestor of the topic without a trailer merge exits 3 saying no integration merge was found and keeps the branch and the worktree"] }
  "single-merge-integration#EC-2": { tests: ["integrations/specsmd/src/git/commands/integrate-single-merge.test.ts::integration and the verify loop > single-merge-integration#EC-2 a bolt without verification/state.json (simple bolt type) skips the gate check and is integrated with one trailer merge"] }
  "single-merge-integration#EC-3": { tests: [] }
  "single-merge-integration#EC-4": { tests: [] }
  "single-merge-integration#EC-5": { tests: ["integrations/specsmd/src/git/commands/integrate-single-merge.test.ts::integration edge cases > single-merge-integration#EC-5 two integrations in a row of independent bolts add two merge commits, one per bolt, and no other commit"] }
  "integration-state-from-git#AC-1": { tests: ["integrations/specsmd/src/git/commands/start-dependency-git.test.ts::bolt start dependency check from git > integration-state-from-git#AC-1 a required bolt integrated by 'the integration merge with the traile…' reachable from the topic passes the dependency check", "integrations/specsmd/src/git/commands/start-dependency-git.test.ts::bolt start dependency check from git > integration-state-from-git#AC-1 a required bolt integrated by 'a merge with another subject and the …' reachable from the topic passes the dependency check", "integrations/specsmd/src/git/commands/start-dependency-git.test.ts::bolt start dependency check from git > integration-state-from-git#AC-1 a required bolt integrated by 'the completion commit of a session bo…' reachable from the topic passes the dependency check"] }
  "integration-state-from-git#AC-2": { tests: ["integrations/specsmd/src/git/commands/start-dependency-git.test.ts::bolt start dependency check from git > integration-state-from-git#AC-2 a leftover integrated_commit of the required bolt at the topic tip that the topic contains is ignored without a trailer commit: exit 3 naming the bolt", "integrations/specsmd/src/git/commands/finish-git-state.test.ts::intent finish integration check from git > integration-state-from-git#AC-2 a complete bolt with a leftover integrated_commit that HEAD contains and no trailer commit exits 3 with a failure of check integration naming it", "integrations/specsmd/src/git/commands/status-git-state.test.ts::status from git > integration-state-from-git#AC-2 a leftover integrated_commit at the topic tip that the topic contains, without a trailer commit, is ignored: the bolt is not integrated"] }
  "integration-state-from-git#AC-3": { tests: ["integrations/specsmd/src/git/state/integration.test.ts::integrationOf by trailer > integration-state-from-git#AC-3 a reachable commit whose trailer Bolt equals the bolt id is the integration commit, with merge false for a plain commit and true for a merge", "integrations/specsmd/src/git/state/integration.test.ts::integrationOf by trailer > integration-state-from-git#AC-3 'a trailer value with a suffix (A-x)' does not count", "integrations/specsmd/src/git/state/integration.test.ts::integrationOf by trailer > integration-state-from-git#AC-3 'a trailer value with a prefix (x-A)' does not count", "integrations/specsmd/src/git/state/integration.test.ts::integrationOf by trailer > integration-state-from-git#AC-3 'the id inside a body line that is not…' does not count", "integrations/specsmd/src/git/state/integration.test.ts::integrationOf by trailer > integration-state-from-git#AC-3 'the id surrounded by spaces in the la…' does not count", "integrations/specsmd/src/git/state/integration.test.ts::integrationOf by trailer > integration-state-from-git#AC-3 'a trailer with another key' does not count", "integrations/specsmd/src/git/state/integration.test.ts::integrationOf by trailer > integration-state-from-git#AC-3 'a trailer Bolt: A on a commit that is…' does not count"] }
  "integration-state-from-git#AC-4": { tests: ["integrations/specsmd/src/git/commands/start-dependency-git.test.ts::bolt start dependency check from git > integration-state-from-git#AC-4 a required bolt merged with the historical subject of its intent and no trailer passes the dependency check", "integrations/specsmd/src/git/state/integration.test.ts::integrationOf by the historical subject > integration-state-from-git#AC-4 a reachable merge with the subject merge(<intent of the bolt>): integrate bolt A and no trailer counts as the integration commit of A", "integrations/specsmd/src/git/state/integration.test.ts::integrationOf by the historical subject > integration-state-from-git#AC-4 a historical subject with 'the intent of another intent' does not count", "integrations/specsmd/src/git/state/integration.test.ts::integrationOf by the historical subject > integration-state-from-git#AC-4 a historical subject with 'another bolt id with A as its prefix' does not count", "integrations/specsmd/src/git/state/integration.test.ts::integrationOf by the historical subject > integration-state-from-git#AC-4 a historical subject with 'a stage instead of a bolt' does not count"] }
  "integration-state-from-git#AC-5": { tests: ["integrations/specsmd/src/git/commands/status-git-state.test.ts::status from git > integration-state-from-git#AC-5 the five kinds of bolts are integrated, unmerged, unmerged, integrated and missing, integrated entries report merge_commit and no integrated_commit is reported"] }
  "integration-state-from-git#AC-6": { tests: ["integrations/specsmd/src/git/commands/finish-git-state.test.ts::intent finish integration check from git > integration-state-from-git#AC-6 an intent whose complete bolts are all integrated by trailer passes the bolt checks", "integrations/specsmd/src/git/commands/finish-git-state.test.ts::intent finish integration check from git > integration-state-from-git#AC-6 a complete bolt whose only trailer commit is not reachable exits 3 with a failure of check integration naming it"] }
  "integration-state-from-git#AC-7": { tests: ["integrations/specsmd/src/git/commands/finish-git-state.test.ts::intent finish branch check > integration-state-from-git#AC-7 an unmerged bolt/<id> of another intent and an unrecorded old-form work branch naming this intent are not reported", "integrations/specsmd/src/git/commands/finish-git-state.test.ts::intent finish branch check > integration-state-from-git#AC-7 f-dd5044302d9f a recorded bolt/<bolt-id> of the intent that HEAD does not contain is reported as a failure of check branch"] }
  "integration-state-from-git#AC-8": { tests: ["integrations/specsmd/src/git/rules/branch-names-classification.test.ts::classifyBranchName carries no ids > integration-state-from-git#AC-8 the classification of 'feature/x' is kind 'topic' with no property other than kind and problems", "integrations/specsmd/src/git/rules/branch-names-classification.test.ts::classifyBranchName carries no ids > integration-state-from-git#AC-8 the classification of 'fix/memory-ttl' is kind 'topic' with no property other than kind and problems", "integrations/specsmd/src/git/rules/branch-names-classification.test.ts::classifyBranchName carries no ids > integration-state-from-git#AC-8 the classification of 'feature/x--construction--core-work--a…' is kind 'work' with no property other than kind and problems", "integrations/specsmd/src/git/rules/branch-names-classification.test.ts::classifyBranchName carries no ids > integration-state-from-git#AC-8 the classification of 'feature/x--inception--alpha-1a2b3c4d' is kind 'work' with no property other than kind and problems", "integrations/specsmd/src/git/rules/branch-names-classification.test.ts::classifyBranchName carries no ids > integration-state-from-git#AC-8 the classification of 'bolt/core-naming-1a2b3c4d' is kind 'bolt' with no property other than kind and problems", "integrations/specsmd/src/git/rules/branch-names-classification.test.ts::classifyBranchName carries no ids > integration-state-from-git#AC-8 the classification of 'release/1.2.0' is kind 'release' with no property other than kind and problems", "integrations/specsmd/src/git/rules/branch-names-classification.test.ts::classifyBranchName carries no ids > integration-state-from-git#AC-8 the classification of 'hotfix/broken-login' is kind 'hotfix' with no property other than kind and problems"] }
  "integration-state-from-git#EC-1": { tests: ["integrations/specsmd/src/git/state/integration.test.ts::integrationOf edge cases > integration-state-from-git#EC-1 two reachable commits with the trailer Bolt: A report the newest one"] }
  "integration-state-from-git#EC-2": { tests: ["integrations/specsmd/src/git/state/integration.test.ts::integrationOf edge cases > integration-state-from-git#EC-2 a reverted integration merge still counts as integrated (ancestry only, documented limitation)"] }
  "integration-state-from-git#EC-3": { tests: ["integrations/specsmd/src/git/state/integration.test.ts::integrationOf edge cases > integration-state-from-git#EC-3 a topic branch that does not exist locally makes the lookup use HEAD", "integrations/specsmd/src/git/state/integration.test.ts::integrationOf edge cases > integration-state-from-git#EC-3 an existing topic branch is the reference ref, not HEAD"] }
  "integration-state-from-git#EC-4": { tests: ["integrations/specsmd/src/git/state/integration.test.ts::integrationOf edge cases > integration-state-from-git#EC-4 'a legacy id without a hash is matched…'", "integrations/specsmd/src/git/state/integration.test.ts::integrationOf edge cases > integration-state-from-git#EC-4 'a legacy id does not match a trailer …'", "integrations/specsmd/src/git/state/integration.test.ts::integrationOf edge cases > integration-state-from-git#EC-4 'a hashed id does not match the traile…'"] }
  "integration-state-from-git#EC-5": { tests: ["integrations/specsmd/src/git/commands/status-git-state.test.ts::status from git > integration-state-from-git#EC-5 a history walk that fails gives the state unknown with a warning naming the bolt", "integrations/specsmd/src/git/state/integration.test.ts::integrationOf edge cases > integration-state-from-git#EC-5 a history walk that fails is refused with exit 3 instead of reporting no integration"] }
  "upstream-sync-policy#AC-1": { tests: ["integrations/specsmd/src/git/commands/sync.test.ts::sync of the topic branch > upstream-sync-policy#AC-1 a clean topic without verify loops fetches the remote and adds one --no-ff merge commit whose second parent is origin/dev"] }
  "upstream-sync-policy#AC-2": { tests: ["integrations/specsmd/src/git/commands/sync.test.ts::sync of the topic branch > upstream-sync-policy#AC-2 a topic that already contains origin/dev exits 0 with up to date and adds no commit"] }
  "upstream-sync-policy#AC-3": { tests: ["integrations/specsmd/src/git/commands/sync.test.ts::sync and the verify loops of the intent > upstream-sync-policy#AC-3 an active verify loop read from 'the topic worktree' exits 3 naming each bolt with its phase and the need of a stable base_commit and test lock", "integrations/specsmd/src/git/commands/sync.test.ts::sync and the verify loops of the intent > upstream-sync-policy#AC-3 an active verify loop read from 'the recorded worktree of an isolated …' exits 3 naming each bolt with its phase and the need of a stable base_commit and test lock", "integrations/specsmd/src/git/commands/sync.test.ts::sync and the verify loops of the intent > upstream-sync-policy#AC-3 an active verify loop read from 'the topic worktree and an isolated wo…' exits 3 naming each bolt with its phase and the need of a stable base_commit and test lock"] }
  "upstream-sync-policy#AC-4": { tests: ["integrations/specsmd/src/git/commands/sync.test.ts::sync and the verify loops of the intent > upstream-sync-policy#AC-4 an unintegrated isolated bolt whose verify loop has started exits 3 naming the bolt and nothing is merged"] }
  "upstream-sync-policy#AC-5": { tests: ["integrations/specsmd/src/git/commands/sync.test.ts::sync of the topic branch > upstream-sync-policy#AC-5 a conflict with the target aborts the merge, leaves the topic clean on the pre-merge commit, lists the files and exits 6"] }
  "upstream-sync-policy#AC-6": { tests: ["integrations/specsmd/src/git/commands/sync.test.ts::sync of the topic branch > upstream-sync-policy#AC-6 'a dirty topic worktree' exits 3 and nothing is merged", "integrations/specsmd/src/git/commands/sync.test.ts::sync of the topic branch > upstream-sync-policy#AC-6 'a current branch other than the topic…' exits 3 and nothing is merged", "integrations/specsmd/src/git/commands/sync.test.ts::sync of the topic branch > upstream-sync-policy#AC-6 'a fetch failure' exits 5 and nothing is merged", "integrations/specsmd/src/git/commands/sync.test.ts::sync of the topic branch > upstream-sync-policy#AC-6 with --no-fetch the existing refs/remotes/origin/dev is merged without a fetch"] }
  "upstream-sync-policy#AC-7": { tests: ["integrations/specsmd/src/git/commands/sync.test.ts::sync of the topic branch > upstream-sync-policy#AC-7 a successful sync changes no bolt/<bolt-id> branch of the intent"] }
  "upstream-sync-policy#AC-8": { tests: ["integrations/specsmd/src/hook/git-rules-bolt-merge.test.ts::merges into a bolt branch > upstream-sync-policy#AC-8 git merge feature/x on a bolt branch is denied: bolt branches receive no merges and conflicts are resolved on the topic branch after the bolt is complete", "integrations/specsmd/src/hook/git-rules-bolt-merge.test.ts::merges into a bolt branch > upstream-sync-policy#AC-8 git merge --no-ff origin/dev on a bolt branch is denied: bolt branches receive no merges and conflicts are resolved on the topic branch after the bolt is complete", "integrations/specsmd/src/hook/git-rules-bolt-merge.test.ts::merges into a bolt branch > upstream-sync-policy#AC-8 git merge -m 'feat(core): sync' feature/x on a bolt branch is denied: bolt branches receive no merges and conflicts are resolved on the topic branch after the bolt is complete", "integrations/specsmd/src/hook/git-rules-bolt-merge.test.ts::merges into a bolt branch > upstream-sync-policy#AC-8 git pull on a bolt branch is denied: bolt branches receive no merges and conflicts are resolved on the topic branch after the bolt is complete", "integrations/specsmd/src/hook/git-rules-bolt-merge.test.ts::merges into a bolt branch > upstream-sync-policy#AC-8 git pull origin dev on a bolt branch is denied: bolt branches receive no merges and conflicts are resolved on the topic branch after the bolt is complete", "integrations/specsmd/src/hook/git-rules-bolt-merge.test.ts::merges into a bolt branch > upstream-sync-policy#AC-8 git pull --rebase origin dev on a bolt branch is denied: bolt branches receive no merges and conflicts are resolved on the topic branch after the bolt is complete"] }
  "upstream-sync-policy#AC-9": { tests: ["integrations/specsmd/src/git/commands/sync.test.ts::sync and the verify loops of the intent > upstream-sync-policy#AC-9 a bolt whose verify loop is complete but whose isolated branch is not integrated does not refuse sync"] }
  "upstream-sync-policy#EC-1": { tests: ["integrations/specsmd/src/git/commands/sync.test.ts::sync and the verify loops of the intent > upstream-sync-policy#EC-1 a bolt whose verify loop is aborted and whose branch is not integrated does not refuse sync"] }
  "upstream-sync-policy#EC-2": { tests: ["integrations/specsmd/src/git/commands/sync.test.ts::sync and the verify loops of the intent > upstream-sync-policy#EC-2 a state.json with 'invalid JSON' exits 3 naming the file (fail closed)", "integrations/specsmd/src/git/commands/sync.test.ts::sync and the verify loops of the intent > upstream-sync-policy#EC-2 a state.json with 'an unknown phase' exits 3 naming the file (fail closed)"] }
  "upstream-sync-policy#EC-3": { tests: ["integrations/specsmd/src/git/commands/sync.test.ts::sync and the verify loops of the intent > upstream-sync-policy#EC-3 a removed bolt worktree with its branch present has its state.json read from the branch tip"] }
  "upstream-sync-policy#EC-4": { tests: ["integrations/specsmd/src/git/commands/sync.test.ts::sync and the verify loops of the intent > upstream-sync-policy#EC-4 a complete session bolt and integrated isolated bolts let sync proceed"] }
  "upstream-sync-policy#EC-5": { tests: ["integrations/specsmd/src/git/commands/sync.test.ts::sync with a local-only target branch > upstream-sync-policy#EC-5 with --no-fetch a local-only target merges refs/heads/<target>", "integrations/specsmd/src/git/commands/sync.test.ts::sync with a local-only target branch > upstream-sync-policy#EC-5 without --no-fetch a target missing on the remote exits 3 naming the missing remote branch"] }
  "integration-conflict-on-topic#AC-1": { tests: [] }
  "integration-conflict-on-topic#AC-2": { tests: ["integrations/specsmd/src/git/commands/integrate-continue.test.ts::a conflicting integration > integration-conflict-on-topic#AC-2 the output lists the conflicting files and the resolution procedure on the topic branch ending with integrate --continue, and never tells to merge the topic into the bolt branch"] }
  "integration-conflict-on-topic#AC-3": { tests: ["integrations/specsmd/src/git/commands/integrate-continue.test.ts::integrate --continue > integration-conflict-on-topic#AC-3 a resolved merge in progress of bolt/<bolt-id> is committed as the integration merge with the trailers, the topic gains one first-parent commit and the bolt branch and worktree are removed"] }
  "integration-conflict-on-topic#AC-4": { tests: ["integrations/specsmd/src/git/commands/integrate-continue.test.ts::integrate --continue > integration-conflict-on-topic#AC-4 --continue with 'no merge in progress' exits 3 naming the reason and nothing is committed or removed", "integrations/specsmd/src/git/commands/integrate-continue.test.ts::integrate --continue > integration-conflict-on-topic#AC-4 --continue with 'a MERGE_HEAD that is not the tip of b…' exits 3 naming the reason and nothing is committed or removed", "integrations/specsmd/src/git/commands/integrate-continue.test.ts::integrate --continue > integration-conflict-on-topic#AC-4 --continue with 'unmerged paths' exits 3 naming the reason and nothing is committed or removed"] }
  "integration-conflict-on-topic#AC-5": { tests: ["integrations/specsmd/src/git/commands/integrate-continue.test.ts::integrate --continue > integration-conflict-on-topic#AC-5 integrate of a bolt whose gate phase is not complete or aborted exits 3 saying conflicts are resolved after the bolt is complete", "integrations/specsmd/src/git/commands/integrate-continue.test.ts::integrate --continue > integration-conflict-on-topic#AC-5 integrate --continue of a bolt whose gate phase is active exits 3 and leaves the merge in progress untouched"] }
  "integration-conflict-on-topic#AC-6": { tests: ["integrations/specsmd/src/git/commands/integrate-continue.test.ts::integrate --continue > integration-conflict-on-topic#AC-6 a resolution that adds files outside the bolt changes is committed with a body listing the paths of the merge result against the first parent and the message passes the commit rules"] }
  "integration-conflict-on-topic#EC-1": { tests: ["integrations/specsmd/src/git/commands/integrate-continue.test.ts::integrate --continue edge cases > integration-conflict-on-topic#EC-1 a manual merge committed with plain git commit makes a rerun of integrate exit 3 telling to reset the merge commit and use --continue"] }
  "integration-conflict-on-topic#EC-2": { tests: ["integrations/specsmd/src/git/commands/integrate-continue.test.ts::integrate --continue edge cases > integration-conflict-on-topic#EC-2 a resolution with further code changes is committed as staged without running any verification"] }
  "integration-conflict-on-topic#EC-3": { tests: ["integrations/specsmd/src/git/commands/integrate-continue.test.ts::integrate --continue edge cases > integration-conflict-on-topic#EC-3 --continue for a session bolt exits 2 saying session bolts have no merge"] }
  "integration-conflict-on-topic#EC-4": { tests: ["integrations/specsmd/src/git/commands/integrate-continue.test.ts::integrate --continue edge cases > integration-conflict-on-topic#EC-4 unrelated uncommitted changes of the topic worktree besides the merge exit 3 listing them and nothing is committed"] }
properties:
  - { ref: "single-merge-integration#AC-6", test: "integrations/specsmd/src/git/commands/integrate-single-merge.test.ts::integration properties > single-merge-integration#AC-6 property: any refused integrate leaves the topic HEAD, every bolt/<bolt-id> ref and the status of the topic worktree unchanged and exits with the code of its cause" }
  - { ref: "single-merge-integration#AC-7", test: "integrations/specsmd/src/git/commands/integrate-single-merge.test.ts::integration properties > single-merge-integration#AC-6 property: any refused integrate leaves the topic HEAD, every bolt/<bolt-id> ref and the status of the topic worktree unchanged and exits with the code of its cause" }
  - { ref: "single-merge-integration#EC-3", test: "integrations/specsmd/src/git/commands/integrate-single-merge.test.ts::integration properties > single-merge-integration#AC-6 property: any refused integrate leaves the topic HEAD, every bolt/<bolt-id> ref and the status of the topic worktree unchanged and exits with the code of its cause" }
  - { ref: "single-merge-integration#EC-4", test: "integrations/specsmd/src/git/commands/integrate-single-merge.test.ts::integration properties > single-merge-integration#AC-6 property: any refused integrate leaves the topic HEAD, every bolt/<bolt-id> ref and the status of the topic worktree unchanged and exits with the code of its cause" }
  - { ref: "integration-conflict-on-topic#AC-1", test: "integrations/specsmd/src/git/commands/integrate-single-merge.test.ts::integration properties > single-merge-integration#AC-6 property: any refused integrate leaves the topic HEAD, every bolt/<bolt-id> ref and the status of the topic worktree unchanged and exits with the code of its cause" }
  - { ref: "single-merge-integration#AC-1", test: "integrations/specsmd/src/git/commands/integrate-single-merge.test.ts::integration properties > single-merge-integration#AC-1 property: any successful integration of an isolated bolt grows the first-parent history of the topic by exactly one commit" }
  - { ref: "integration-conflict-on-topic#AC-3", test: "integrations/specsmd/src/git/commands/integrate-single-merge.test.ts::integration properties > single-merge-integration#AC-1 property: any successful integration of an isolated bolt grows the first-parent history of the topic by exactly one commit" }
  - { ref: "upstream-sync-policy#AC-3", test: "integrations/specsmd/src/git/commands/sync.test.ts::sync properties > upstream-sync-policy#AC-3 property: any refused sync leaves the topic HEAD, every bolt/<bolt-id> ref and the status of the topic worktree unchanged and exits with the code of its cause" }
  - { ref: "upstream-sync-policy#AC-4", test: "integrations/specsmd/src/git/commands/sync.test.ts::sync properties > upstream-sync-policy#AC-3 property: any refused sync leaves the topic HEAD, every bolt/<bolt-id> ref and the status of the topic worktree unchanged and exits with the code of its cause" }
  - { ref: "upstream-sync-policy#AC-5", test: "integrations/specsmd/src/git/commands/sync.test.ts::sync properties > upstream-sync-policy#AC-3 property: any refused sync leaves the topic HEAD, every bolt/<bolt-id> ref and the status of the topic worktree unchanged and exits with the code of its cause" }
  - { ref: "upstream-sync-policy#AC-6", test: "integrations/specsmd/src/git/commands/sync.test.ts::sync properties > upstream-sync-policy#AC-3 property: any refused sync leaves the topic HEAD, every bolt/<bolt-id> ref and the status of the topic worktree unchanged and exits with the code of its cause" }
  - { ref: "integration-conflict-on-topic#AC-4", test: "integrations/specsmd/src/git/commands/integrate-continue.test.ts::integrate --continue edge cases > integration-conflict-on-topic#AC-4 property: any refused integrate --continue leaves the topic HEAD, the bolt refs, the status and the merge in progress of the topic worktree unchanged" }
  - { ref: "integration-state-from-git#AC-3", test: "integrations/specsmd/src/git/state/integration.test.ts::integrationOf by trailer > integration-state-from-git#AC-3 property: integrationOf returns a commit only when it is reachable and its Bolt trailer equals the id exactly or its subject is the integration subject of the bolt's intent" }
extensions: {}
```

## Properties

- `integration-state-from-git#AC-3`: for any bolt id A and any commit c, `integrationOf(A)` returns c only when c is
  reachable from the reference ref and its `Bolt` trailer equals A exactly or its subject is
  `merge(<intent of A>): integrate bolt A` - `integration.test.ts` property; generator: kebab ids, 1..4 commits of the
  kinds exact trailer, suffix or prefix trailer, body line, own or other intent subject, plain, each reachable or not.
- `single-merge-integration#AC-6`, `#AC-7`, `#EC-3`, `#EC-4`, `integration-conflict-on-topic#AC-1`: for any refused
  `integrate`, the topic HEAD, every `bolt/<bolt-id>` ref, the worktrees and the status of the topic worktree are
  unchanged and the exit code is that of the cause - `integrate-single-merge.test.ts` refusal property; generator: gate
  phase in the bolt worktree, the topic tree or a session bolt, invalid state file, dirty topic, dirty bolt, no changes,
  run from the bolt worktree, bolt of another intent, conflict (every cause also as an example).
- `single-merge-integration#AC-1`, `integration-conflict-on-topic#AC-3`: for any successful integration of an isolated
  bolt the first-parent history of the topic grows by exactly one commit - `integrate-single-merge.test.ts` first-parent
  property; generator: record location, provider git or orca, plain or `--continue` after a conflict, 0..2 extra files.
- `upstream-sync-policy#AC-3..AC-6`: for any refused `sync`, the topic HEAD, every bolt ref and the status of the topic
  worktree are unchanged and the exit code is that of the cause - `sync.test.ts` property; generator: active loop in
  the topic tree or a bolt worktree, conflict, dirty topic, other branch, fetch failure.
- `integration-conflict-on-topic#AC-4`: for any refused `integrate --continue`, HEAD, bolt refs, status and the merge
  in progress are unchanged - `integrate-continue.test.ts` property; generator: active gate, no merge, unmerged paths,
  unrelated change, wrong `MERGE_HEAD`.

## Manual Criteria

None.

## Unplanned regression tests

These tests assert behaviour that already holds, so they pass at red and are not in the traceability block; they are
locked with the other tests and checked by every green run. The criteria they name are covered by planned tests or a
property (single-merge-integration AC-6, EC-3, EC-4 and integration-conflict-on-topic AC-1 through the refusal
property of `integrate`).

- `integrations/specsmd/src/git/commands/integrate-single-merge.test.ts::integration of an isolated bolt > regression single-merge-integration#AC-6 'a dirty topic worktree' exits 3 and the topic HEAD is unchanged`
- `integrations/specsmd/src/git/commands/integrate-single-merge.test.ts::integration of an isolated bolt > regression single-merge-integration#AC-6 'a dirty bolt worktree' exits 3 and the topic HEAD is unchanged`
- `integrations/specsmd/src/git/commands/integrate-single-merge.test.ts::integration of an isolated bolt > regression single-merge-integration#AC-6 a bolt branch without changes against the topic exits 3 and the topic HEAD is unchanged`
- `integrations/specsmd/src/git/commands/integrate-single-merge.test.ts::integration edge cases > regression single-merge-integration#EC-3 integrate run from the bolt worktree exits 3 and nothing is merged`
- `integrations/specsmd/src/git/commands/integrate-single-merge.test.ts::integration edge cases > regression single-merge-integration#EC-4 a bolt of another intent exits 3 naming the owning intent`
- `integrations/specsmd/src/git/commands/integrate-continue.test.ts::a conflicting integration > regression integration-conflict-on-topic#AC-1 integrate exits 6, the topic worktree is clean on the pre-merge commit and bolt/<bolt-id> and its worktree are kept`
- `integrations/specsmd/src/git/commands/start-dependency-git.test.ts::bolt start dependency check from git > regression integration-state-from-git#AC-1 a required bolt for which 'no commit names it' exits 3 naming it as not integrated into the topic branch`
- `integrations/specsmd/src/git/commands/start-dependency-git.test.ts::bolt start dependency check from git > regression integration-state-from-git#AC-1 a required bolt for which 'only a trailer with a suffix names it' exits 3 naming it as not integrated into the topic branch`
- `integrations/specsmd/src/git/commands/start-dependency-git.test.ts::bolt start dependency check from git > regression integration-state-from-git#AC-1 a required bolt for which 'the trailer is on a commit the topic …' exits 3 naming it as not integrated into the topic branch`
- `integrations/specsmd/src/hook/git-rules-bolt-merge.test.ts::merges into a bolt branch > regression upstream-sync-policy#AC-8 git merge feature/x on a topic branch stays allowed`
- `integrations/specsmd/src/hook/git-rules-bolt-merge.test.ts::merges into a bolt branch > regression upstream-sync-policy#AC-8 git merge --no-ff origin/dev on a topic branch stays allowed`
- `integrations/specsmd/src/hook/git-rules-bolt-merge.test.ts::merges into a bolt branch > regression upstream-sync-policy#AC-8 git merge -m 'feat(core): sync' feature/x on a topic branch stays allowed`
- `integrations/specsmd/src/hook/git-rules-bolt-merge.test.ts::merges into a bolt branch > regression upstream-sync-policy#AC-8 git pull on a topic branch stays allowed`
- `integrations/specsmd/src/hook/git-rules-bolt-merge.test.ts::merges into a bolt branch > regression upstream-sync-policy#AC-8 git pull origin dev on a topic branch stays allowed`
- `integrations/specsmd/src/hook/git-rules-bolt-merge.test.ts::merges into a bolt branch > regression upstream-sync-policy#AC-8 git pull --rebase origin dev on a topic branch stays allowed`
- `integrations/specsmd/src/hook/git-rules-bolt-merge.test.ts::merges into a bolt branch > regression upstream-sync-policy#AC-8 git merge --abort on a bolt branch stays allowed`
- `integrations/specsmd/src/hook/git-rules-bolt-merge.test.ts::merges into a bolt branch > regression upstream-sync-policy#AC-8 git merge --quit on a bolt branch stays allowed`
- `integrations/specsmd/src/hook/git-rules-bolt-merge.test.ts::merges into a bolt branch > regression upstream-sync-policy#AC-8 git merge --continue on a bolt branch stays allowed`
- `integrations/specsmd/src/git/rules/branch-names-classification.test.ts::classifyBranchName carries no ids > regression integration-state-from-git#AC-8 the classification of 'main' is kind 'protected' with no property other than kind and problems`
- `integrations/specsmd/src/git/rules/branch-names-classification.test.ts::classifyBranchName carries no ids > regression integration-state-from-git#AC-8 the classification of 'foo/x' is kind 'invalid' with no property other than kind and problems`
- `integrations/specsmd/src/git/commands/start-session-unparsable-record.test.ts::session bolt start with a bolt.md that cannot be parsed > f-a57d6bff14e3 session-bolt-on-topic#AC-5 an unparsable bolt.md of a bolt with the hash of the intent refuses the session bolt with exit 3 naming it and writes nothing`
- `integrations/specsmd/src/git/commands/start-session-unparsable-record.test.ts::session bolt start with a bolt.md that cannot be parsed > f-a57d6bff14e3 session-bolt-on-topic#AC-5 an unparsable bolt.md of a bolt with the hash of another intent is skipped and the session bolt starts`

`f-a57d6bff14e3` (deferred finding of git-model-branches-44ef99e2): the fail-closed refusal of `bolt start` on an
unparsable `bolt.md` of the intent already exists (`start.ts` `assertNoActiveSession`); its regression tests are the
two `start-session-unparsable-record.test.ts` entries above, outside the red set.

## Updated existing tests

- `integrate.test.ts`: the AC-1 test asserts the merge as the topic HEAD and no `integrated_commit` / `record_commit`
  field; the text output names `HEAD`; EC-2, EC-8 and EC-3 no longer read `integrated_commit` or `record_commit`; the
  EC-9 record-commit test is removed.
- `integrate-rerun.test.ts`: the rerun result has `merge_commit` and no `record_commit` / `integrated_commit`; the
  record of the first run is compared with the topic HEAD instead of `integrated_commit`.
- `integrate-recovery.test.ts`: the EC-6 tests of a failed record write are removed; EC-7 titles name the trailer merge.
- `integrate-extra-findings.test.ts`: the EC-7 tests of an uncommitted record (f-3874bba9822b) are removed.
- `hardening-integrate.test.ts`: EC-22 reports the merge commit only; the comment on `docs` in the type list updated.
- `hardening-record-type.test.ts`: rewritten: local-merge under a type list without `docs` and `merge` leaves the merge
  as the topic HEAD.
- `messages/templates.test.ts`: tests and samples of `renderIntegrationRecordMessage` removed.
- `status.test.ts`, `status-sources.test.ts`: the integrated bolt is integrated by a trailer commit and reports
  `merge_commit`; the tests in which a recorded `integrated_commit` decides are removed.
- `hardening-status.test.ts`: EC-24 records the broken work branch in a bolt record (only recorded branches are read).
- `finish.test.ts` and the shared `completeTopic`: the fixture bolt is integrated by a commit with its trailers; branch
  failures use the recorded `WORK_BRANCH`; integration failures use a second bolt without a reachable trailer commit.
- `start.test.ts`, `start-findings.test.ts`: `core-base` is integrated by a commit with its trailer.
- `rules/branch-names.test.ts`, `rules/branch-names-bolt.test.ts`: assertions of the parsed parts removed; the split
  test is removed.

## Extensions

None yet.

## Amendments

- Conflict `c-fa505e3037e1` (resolved test-wrong): `integrate-single-merge.test.ts` AC-5 expects `orca.removed` to be `[bolt.dir]`, because the failed first removal of the Orca double is not recorded; nothing else changed.
