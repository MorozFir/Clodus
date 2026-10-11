---
stage: test
bolt: orca-live-check-smoke-ba4ddd98
created: 2026-10-11T14:40:00Z
---

# Test Plan - orca-live-check

## Summary

Three planned test files with 17 planned tests (two of them property tests) plus unplanned regression tests in three files
(`orca-live.test.ts`, `orca-fixture.test.ts` and the changed `integrate-recovery.test.ts`). Tests use real temporary git
repositories with a bare local remote (`shared/test-helpers`, `git/test-helpers`), the in-process CLI runner `runGitCli`
and the `FakeOrca` double. `FakeOrca` is extended with an asynchronous removal (`removal: { delayMs, never, keepsBranch }`,
`settled()`), a renderer of the create reply in the shape of the live runtime (`renderOrcaCreateReply`,
`FakeOrca.createReply()`) and `liveOrcaDecision` (switch of the live test). No stub files: `stub_files` is empty and the
new optional `OrcaProviderOptions.removal` is passed to the present code, which ignores it, so the tests fail by assertion.

At red, 15 of the 17 planned tests fail by assertion. `orca-provider-live-smoke#EC-3` is a regression guard of the
present refusal and passes at red; `inception-commit-paths#EC-2` passes at red because the present behavior already
matches (both are noted in the plan as possible). Manual criteria AC-1, AC-2, AC-3 are covered by the unplanned tests below.

Existing test changed: `src/git/commands/integrate-recovery.test.ts`, test "a recorded integrated_commit and a work branch
that is gone" now expects exit 0 and "already integrated"/"already merged" (it expected exit 3), per design decision 2.

## Tests

- `src/git/worktree/orca-provider-remove.test.ts` - `remove` of the Orca provider with an asynchronous runtime: waits for
  the worktree removal, branch deleted only when it still exists, refusal (exit 3) naming the worktree when it stays
  registered after the bound; property over removal delays. `orca-provider-live-smoke#EC-1`.
- `src/git/commands/integrate-rerun.test.ts` - rerun of `aidlc-git integrate` after a completed bolt or stage integration
  (exit 0, already integrated, nothing changed), integrate with an asynchronous Orca removal, missing work branch without a
  record still exit 3. `orca-provider-live-smoke#EC-2`, `#EC-3`.
- `src/git/commands/commit-inception.test.ts` - paths of `aidlc-git commit --stage inception`: bolt.md files of the intent
  and the story index, other intents, unreadable records and invalid names, other files of a bolt directory, unchanged
  state; property over other intents. `inception-commit-paths#AC-1`, `#AC-2`, `#EC-1`, `#EC-2`, `#EC-3`.

Unplanned regression tests (for the manual criteria):

- `src/git/worktree/orca-live.test.ts` - opt-in live test (`AIDLC_GIT_LIVE_ORCA=1`, skipped when the variable is unset or
  Orca is unreachable) that creates and removes one real Orca worktree for the branch `fix/aidlc-live-<random>` from an
  explicit base commit; regression tests of the switch helper `liveOrcaDecision`. `orca-provider-live-smoke#AC-1`, `#AC-2`.
- `src/git/worktree/orca-fixture.test.ts` - the real client parses the recorded reply
  (`testdata/orca/worktree-create-reply.json`); the reply rendered by the fake has the key structure of the recorded one.
  `orca-provider-live-smoke#AC-3`.
- `src/git/commands/integrate-rerun.test.ts` :: EC-3 test (`orca-provider-live-smoke#EC-3`), passes at red, run at green.
- `src/git/commands/commit-inception.test.ts` :: EC-2 test (`inception-commit-paths#EC-2`), passes at red, run at green.
- `src/git/commands/integrate-recovery.test.ts` (changed test, see Summary).

## Stubs

none

## Traceability

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "orca-provider-live-smoke#AC-1": { manual: "Needs a live Orca runtime and creates a real worktree; checked by the opt-in test src/git/worktree/orca-live.test.ts run with AIDLC_GIT_LIVE_ORCA=1 in round 1 of the verify stage (output quoted in the report)" }
  "orca-provider-live-smoke#AC-2": { manual: "A test skipped by design cannot fail at red; checked by the vitest JSON of the green gate (live test reported as skipped without the variable) and by the regression tests of liveOrcaDecision in src/git/worktree/orca-live.test.ts" }
  "orca-provider-live-smoke#AC-3": { manual: "The aligned fake and the comparison are both test-side and cannot be red; checked by the regression tests in src/git/worktree/orca-fixture.test.ts at the green gate" }
  "orca-provider-live-smoke#EC-1": { tests: ["integrations/specsmd/src/git/worktree/orca-provider-remove.test.ts::orca provider remove with an asynchronous runtime > orca-provider-live-smoke#EC-1 waits for a delayed worktree removal and deletes the branch", "integrations/specsmd/src/git/worktree/orca-provider-remove.test.ts::orca provider remove with an asynchronous runtime > orca-provider-live-smoke#EC-1 does not fail when the runtime deleted the branch itself", "integrations/specsmd/src/git/worktree/orca-provider-remove.test.ts::orca provider remove with an asynchronous runtime > orca-provider-live-smoke#EC-1 refuses when the worktree stays registered after the bound and keeps the branch", "integrations/specsmd/src/git/worktree/orca-provider-remove.test.ts::orca provider remove with an asynchronous runtime > orca-provider-live-smoke#EC-1 property: any removal delay shorter than the bound ends with an unregistered worktree and no branch"] }
  "orca-provider-live-smoke#EC-2": { tests: ["integrations/specsmd/src/git/commands/integrate-rerun.test.ts::the rerun after a completed integration > orca-provider-live-smoke#EC-2 rerun of a completed bolt integration exits 0 as already integrated", "integrations/specsmd/src/git/commands/integrate-rerun.test.ts::the rerun after a completed integration > orca-provider-live-smoke#EC-2 rerun of a completed stage integration exits 0 as already integrated", "integrations/specsmd/src/git/commands/integrate-rerun.test.ts::the rerun after a completed integration > orca-provider-live-smoke#EC-2 rerun of a completed bolt integration keeps the record of the first run", "integrations/specsmd/src/git/commands/integrate-rerun.test.ts::the rerun after a completed integration > orca-provider-live-smoke#EC-2 rerun of a completed stage integration keeps the stage record", "integrations/specsmd/src/git/commands/integrate-rerun.test.ts::integrate with an asynchronous Orca removal > orca-provider-live-smoke#EC-2 integrate with an asynchronous Orca removal completes with exit 0", "integrations/specsmd/src/git/commands/integrate-rerun.test.ts::integrate with an asynchronous Orca removal > orca-provider-live-smoke#EC-2 integrate with an asynchronous Orca removal that leaves the branch completes with exit 0"] }
  "orca-provider-live-smoke#EC-3": { manual: "passes at red; regression guard of the present exit-3 refusal, run at green; test id src/git/commands/integrate-rerun.test.ts::a missing work branch without a recorded integration > orca-provider-live-smoke#EC-3 missing work branch without a recorded integration still exits 3" }
  "inception-commit-paths#AC-1": { tests: ["integrations/specsmd/src/git/commands/commit-inception.test.ts::the inception commit with bolts and the story index > inception-commit-paths#AC-1 commits the bolt.md files of the intent and the story index without a warning"] }
  "inception-commit-paths#AC-2": { tests: ["integrations/specsmd/src/git/commands/commit-inception.test.ts::the inception commit with bolts and the story index > inception-commit-paths#AC-2 leaves the bolt directory of another intent uncommitted and lists it in the warning", "integrations/specsmd/src/git/commands/commit-inception.test.ts::the inception commit with bolts and the story index > inception-commit-paths#AC-2 property: the bolt files of any other intent are never part of the inception commit"] }
  "inception-commit-paths#EC-1": { tests: ["integrations/specsmd/src/git/commands/commit-inception.test.ts::the inception commit with bolts and the story index > inception-commit-paths#EC-1 skips a bolt.md without an intent and an invalid bolt directory name and lists them"] }
  "inception-commit-paths#EC-2": { manual: "passes at red; regression guard of the present behavior, run at green; test id src/git/commands/commit-inception.test.ts::the inception commit with bolts and the story index > inception-commit-paths#EC-2 commits only the intent directory when the story index and the bolts are unchanged" }
  "inception-commit-paths#EC-3": { tests: ["integrations/specsmd/src/git/commands/commit-inception.test.ts::the inception commit with bolts and the story index > inception-commit-paths#EC-3 does not commit other files of the bolt directory"] }
properties:
  - { ref: "orca-provider-live-smoke#EC-1", test: "integrations/specsmd/src/git/worktree/orca-provider-remove.test.ts::orca provider remove with an asynchronous runtime > orca-provider-live-smoke#EC-1 property: any removal delay shorter than the bound ends with an unregistered worktree and no branch" }
  - { ref: "inception-commit-paths#AC-2", test: "integrations/specsmd/src/git/commands/commit-inception.test.ts::the inception commit with bolts and the story index > inception-commit-paths#AC-2 property: the bolt files of any other intent are never part of the inception commit" }
extensions: {}
```

## Properties

- `orca-provider-live-smoke#EC-1`: for any removal delay shorter than the bound, `remove` returns after the worktree is no
  longer registered and leaves no branch behind - `src/git/worktree/orca-provider-remove.test.ts::orca provider remove with an asynchronous runtime > orca-provider-live-smoke#EC-1 property: any removal delay shorter than the bound ends with an unregistered worktree and no branch`; generator: delay 0..200 ms, runtime keeps or deletes the branch.
- `inception-commit-paths#AC-2`: for any bolt whose intent differs from the given intent, the inception commit does not
  contain its files - `src/git/commands/commit-inception.test.ts::the inception commit with bolts and the story index > inception-commit-paths#AC-2 property: the bolt files of any other intent are never part of the inception commit`; generator: intent id `<a-z{3,8}>-<hex8>` different from the given one, bolt name `<a-z{3,8}>-<a-z{3,8}>-<hex8>`.

## Manual Criteria

- `orca-provider-live-smoke#AC-1`: needs a live Orca runtime and creates a real worktree; checked at round 1 of the verify
  stage by running `AIDLC_GIT_LIVE_ORCA=1 npx vitest run src/git/worktree/orca-live.test.ts` (test
  `orca-live.test.ts::the live Orca runtime > orca-provider-live-smoke#AC-1 creates a real worktree through the provider, verifies the rename and the path and removes it again`).
  Run at red against the present code: the create step passes (reply parsed, branch renamed, path registered), `provider.remove`
  fails with `cannot delete branch ... used by worktree` (the asynchronous removal of EC-1); the cleanup left no worktree or branch.
- `orca-provider-live-smoke#AC-2`: a test skipped by design cannot fail at red; checked at the green gate (live test reported
  as skipped without the variable) and by the passing tests of `liveOrcaDecision` in `src/git/worktree/orca-live.test.ts`.
- `orca-provider-live-smoke#EC-3`: passes at red (regression guard); run at the green gate.
- `inception-commit-paths#EC-2`: passes at red (regression guard); run at the green gate.
- `orca-provider-live-smoke#AC-3`: both sides of the comparison are test-side and cannot be red; checked at the green gate by
  `src/git/worktree/orca-fixture.test.ts` (3 tests, passing at red).

## Extensions

none
