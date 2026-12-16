---
stage: test
bolt: publish-merge-command-3bf017c1
created: 2026-12-15T18:30:00Z
---

# Test Plan - publish-merge

## Summary

5 new test files with 83 tests, 3 of them property tests (fast-check). Every test drives the CLI in process through
`runGitCli` with a delivery fixture (`makeDeliveryEnv` + `completeTopic`): git runs for real against a bare local
remote, and `pr_tool` is an in-memory runner passed as `deps.prRunner` together with a fake `deps.sleep` and
`deps.now`. The runner records every call (full argv with the program first, cwd, fake-clock time) and starts no
process. It answers the gh call shapes of the plan (`pr list --head --base --state open --json ...`,
`pr checks <n> --json name,state` with exit 8 for pending checks, exit 1 for failing ones and exit 1 with
`no checks reported` and empty stdout when there are none, `pr view <n> --json url,mergeCommit`,
`pr merge <n> ...`, `pr create ...`) and the glab merge shape `mr merge <iid> --sha <sha> --yes`. The `pr_tool`
configured in `memory-bank/git.yaml` is a logging executable named `gh`/`glab` that exits 1. Each test asserts that
this executable was never started, so a call that misses `prRunner` can never reach a real `gh`. Suite results are
written with `writeSuiteResult` into `<git-common-dir>/aidlc/suite-results`. Tests run from a developer environment
(`DEVELOPER_ENV`: `AIDLC_ROLE` and the other worker markers empty). The role tests set the role explicitly.

Shared fixture code was appended to `integrations/specsmd/src/git/test-helpers.ts`: `makeFakePrRunner`,
`makeFakeClock`, `withSeams`, `mergeHarness`, `harnessFor`, `makeMergeEnv`, `openPullRequest`, `recordSuiteResult`,
`commonGitDir`, `runPrMerge`, `reportLine`, `mrChangingCalls`, `pollTimes`, `DEVELOPER_ENV` and the constants
`PR_NUMBER`, `PR_URL`, `MERGE_OID`, `CI_POLL_MS`, `MERGE_FORBIDDEN_FLAGS`, `MR_CHANGING_VERBS`. `withSeams` adds the
seams with `Object.assign`, so the tests type-check both before and after `GitCliDeps` gains `prRunner` and `sleep`.

Existing test changed (unavoidable): `integrations/specsmd/src/git/config/merge-request-limit.test.ts` compared
`config.merge_request` and the committed `merge_request` section with `toEqual` against the two size limits only. Once
`MergeRequestRules` gains `require_ci`/`ci_wait_ms` and `memory-bank/git.yaml` gains `require_ci: false` (this bolt),
those assertions would fail. They now use `toMatchObject` / `arrayContaining` for the size limits. They pass before and
after the change, and the new keys are pinned by `pr-merge-config.test.ts`.

Red run (`npx vitest run <5 files>`): 83 failed, all by assertion. `pr merge` is an unknown command (exit 2). The new
config keys are unknown keys, so loading fails and the tests fail on an assertion. `publish --confirm` uses no runner,
prints no report lines and refuses no worker role. `merge-request-limit.test.ts` still passes (40/40).
`npm run typecheck` and `npm run lint` are clean. Prettier could not be run in this session (outside the bolt
permission profile), so `format:check` on the 7 touched test files is still open.

Assertion conventions that the implementation must meet:

- Exit codes: a precondition, CI gate or worker-role refusal exits 3; an invalid configuration exits 7; a failed merge
  call or a failed publish step exits 1. In the AC-4 publish re-run case either 1 or a non-zero refusal is accepted,
  but the `failed:` line must name the `git push`.
- Naming the check (case-insensitive fragments in stderr): MR/PR count `MR/PR` (plus the topic branch when none
  exists), head vs local tip `local`, head vs remote tip `remote`, suite result `suite` (`aidlc-git intent finish` when
  missing), mergeability `mergeable` or `conflict`/`unknown`, CI the check name, empty checks `merge_request.require_ci`.
- Report: lines starting with `finished:`, `failed:`, `MR/PR:` and `remaining:` on stderr, optionally after a log level
  prefix such as `error: `.
- Dry run: stdout or stderr names the five preconditions and holds the formatted merge command
  `<pr_tool> pr merge 7 --merge --match-head-commit <sha>`. The success output of `--confirm` (stdout) holds the MR/PR
  URL and the merge commit oid from `pr view`.
- Re-run of `publish --confirm` with the topic already pushed at the same commit: the push URL of `origin` is pointed at
  a missing repository, so the run passes only if it makes no push. The remote state is read through the fetch URL.
- The worker-role refusal message matches `/worker role/i` and contains `AIDLC_ROLE`. It also appears when the command
  runs outside any git repository, which shows that the refusal comes before any git call or repository read.
- glab: the contract fixes only the merge call. The fake answers `mr list` and `mr view` with gitlab and gh field names
  side by side, and any other reading glab call with `[]`. The glab tests therefore use `require_ci: false`.

## Tests

- `integrations/specsmd/src/git/commands/pr-merge.test.ts` - `pr merge` dry run (preconditions, printed merge command,
  exit 0/3), the ordered preconditions of `--confirm` and the first failure named with later checks not evaluated,
  the suite result rules, the gh and glab merge calls, the forbidden merge flags (property), and intent refusals before
  any `pr_tool` call (pr-merge-command AC-1..AC-6). Also covers the failed-merge report and the absence of a retry,
  close or edit (publish-merge-failure-report AC-1, AC-2).
- `integrations/specsmd/src/git/commands/pr-merge-ci.test.ts` - CI gate: failing states, pending polls with the fake
  clock at intervals of at least 10 000 ms, timeout at `ci_wait_ms`, a dry run that never polls, polling (property),
  the empty case under `require_ci` true, false and default, and passing states (pr-merge-ci-gate AC-2..AC-5).
- `integrations/specsmd/src/git/config/pr-merge-config.test.ts` - defaults, valid and invalid values of
  `merge_request.require_ci` / `merge_request.ci_wait_ms` (exit 7 naming the key, not as an unknown key), the CLI
  config refusal before any runner call, and the committed `memory-bank/git.yaml` (`require_ci: false` and an
  `# EN:` and then an `# RU:` comment that name `require_ci` above the key) (pr-merge-ci-gate AC-1, AC-6).
- `integrations/specsmd/src/git/commands/publish-rerun.test.ts` - `publish --confirm` re-run with no push and no second
  MR/PR, an existing MR/PR found, a re-run after a failed create, a diverged remote that fails without force, and the
  report for a rejected push, a failed create and a failed second create of a release with the URL of the first MR/PR.
  After a failure there is no retry, no other flags and no close or edit call (publish-merge-failure-report AC-1..AC-4).
- `integrations/specsmd/src/git/commands/role-refusal.test.ts` - worker-role refusal of `publish --confirm` (intent,
  release, hotfix) and `pr merge --confirm` with exit 3, no runner call and no change to refs, work trees or files of
  the common git directory. Also covers the refusal outside a repository, any non-coordinator role value (property),
  dry runs under a worker role, and the coordinator role and an unset role (worker-role-refusal AC-1..AC-3).

## Stubs

none (no `stub_files` declared; the tests import no new module and inject the seams as `GitCliDeps` properties).

## Traceability

The gates read exactly one fenced block with the info string `yaml aidlc-traceability` from this file, so keep a
single block and keep its keys unchanged. Test ids are `<file>::<full test name>`: the vitest full name joins the
describe and test titles with ` > `; Go uses `TestName/subtest`. Every criterion from `vc-01-plan.md` appears under
`criteria` with either `tests` or a `manual` reason. `criteria` stays a flat map keyed by criterion reference however
many criteria the bolt has; it is not split or paginated. Write `properties: []` when there are no property tests and
`extensions: {}` until the verify loop adds entries.

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "pr-merge-command#AC-1":
    tests:
      - "integrations/specsmd/src/git/commands/pr-merge.test.ts::pr merge without --confirm > pr-merge-command#AC-1 dry run prints the preconditions and the merge command, calls no merge and exits 0"
      - "integrations/specsmd/src/git/commands/pr-merge.test.ts::pr merge without --confirm > pr-merge-command#AC-1 dry run exits 3 and names the failed precondition"
  "pr-merge-command#AC-2":
    tests:
      - "integrations/specsmd/src/git/commands/pr-merge.test.ts::pr merge --confirm preconditions > pr-merge-command#AC-2 --confirm refuses with exit 3 and names the check when 'no open MR/PR'"
      - "integrations/specsmd/src/git/commands/pr-merge.test.ts::pr merge --confirm preconditions > pr-merge-command#AC-2 --confirm refuses with exit 3 and names the check when 'two open MR/PRs'"
      - "integrations/specsmd/src/git/commands/pr-merge.test.ts::pr merge --confirm preconditions > pr-merge-command#AC-2 --confirm refuses with exit 3 and names the check when 'the head differs from the local tip'"
      - "integrations/specsmd/src/git/commands/pr-merge.test.ts::pr merge --confirm preconditions > pr-merge-command#AC-2 --confirm refuses with exit 3 and names the check when 'the head differs from the remote tip'"
      - "integrations/specsmd/src/git/commands/pr-merge.test.ts::pr merge --confirm preconditions > pr-merge-command#AC-2 --confirm refuses with exit 3 and names the check when 'no suite result for the head'"
      - "integrations/specsmd/src/git/commands/pr-merge.test.ts::pr merge --confirm preconditions > pr-merge-command#AC-2 --confirm refuses with exit 3 and names the check when 'the MR/PR has conflicts'"
      - "integrations/specsmd/src/git/commands/pr-merge.test.ts::pr merge --confirm preconditions > pr-merge-command#AC-2 --confirm refuses with exit 3 and names the check when 'the mergeability is unknown'"
      - "integrations/specsmd/src/git/commands/pr-merge.test.ts::pr merge --confirm preconditions > pr-merge-command#AC-2 --confirm refuses with exit 3 and names the check when 'a CI check fails'"
      - "integrations/specsmd/src/git/commands/pr-merge.test.ts::pr merge --confirm preconditions > pr-merge-command#AC-2 the first failed check in the order stops the command and the later checks are not evaluated"
  "pr-merge-command#AC-3":
    tests:
      - "integrations/specsmd/src/git/commands/pr-merge.test.ts::pr merge suite result > pr-merge-command#AC-3 a missing suite result names aidlc-git intent finish and runs no suite command"
      - "integrations/specsmd/src/git/commands/pr-merge.test.ts::pr merge suite result > pr-merge-command#AC-3 'a failed suite result of the head' is refused with exit 3 naming the suite result"
      - "integrations/specsmd/src/git/commands/pr-merge.test.ts::pr merge suite result > pr-merge-command#AC-3 'a skipped suite result of the head' is refused with exit 3 naming the suite result"
      - "integrations/specsmd/src/git/commands/pr-merge.test.ts::pr merge suite result > pr-merge-command#AC-3 'a passed result of another commit' is refused with exit 3 naming the suite result"
  "pr-merge-command#AC-4":
    tests:
      - "integrations/specsmd/src/git/commands/pr-merge.test.ts::pr merge --confirm when every check holds > pr-merge-command#AC-4 the merge call is gh pr merge with --merge and --match-head-commit, and the URL and the merge commit are printed"
      - "integrations/specsmd/src/git/commands/pr-merge.test.ts::pr merge --confirm when every check holds > pr-merge-command#AC-4 with pr_tool glab the merge call is glab mr merge with --sha and --yes"
  "pr-merge-command#AC-5":
    tests:
      - "integrations/specsmd/src/git/commands/pr-merge.test.ts::pr merge --confirm when every check holds > pr-merge-command#AC-5 property: for any MR/PR number and head SHA, with gh and glab, the merge argv holds none of --admin, --auto, --squash, --rebase, --delete-branch"
      - "integrations/specsmd/src/git/commands/pr-merge.test.ts::pr merge --confirm when every check holds > pr-merge-command#AC-4 the merge call is gh pr merge with --merge and --match-head-commit, and the URL and the merge commit are printed"
  "pr-merge-command#AC-6":
    tests:
      - "integrations/specsmd/src/git/commands/pr-merge.test.ts::pr merge intent refusals > pr-merge-command#AC-6 'an unknown intent id' is refused with exit 3 before any pr_tool call, with and without --confirm"
      - "integrations/specsmd/src/git/commands/pr-merge.test.ts::pr merge intent refusals > pr-merge-command#AC-6 'an intent without a git block' is refused with exit 3 before any pr_tool call, with and without --confirm"
      - "integrations/specsmd/src/git/commands/pr-merge.test.ts::pr merge intent refusals > pr-merge-command#AC-6 'an intent whose target is its topic' is refused with exit 3 before any pr_tool call, with and without --confirm"
  "pr-merge-ci-gate#AC-1":
    tests:
      - "integrations/specsmd/src/git/config/pr-merge-config.test.ts::merge_request.require_ci and merge_request.ci_wait_ms > pr-merge-ci-gate#AC-1 without the keys require_ci is true and ci_wait_ms is 1800000"
      - "integrations/specsmd/src/git/config/pr-merge-config.test.ts::merge_request.require_ci and merge_request.ci_wait_ms > pr-merge-ci-gate#AC-1 valid values are read from 'require_ci false'"
      - "integrations/specsmd/src/git/config/pr-merge-config.test.ts::merge_request.require_ci and merge_request.ci_wait_ms > pr-merge-ci-gate#AC-1 valid values are read from 'require_ci true'"
      - "integrations/specsmd/src/git/config/pr-merge-config.test.ts::merge_request.require_ci and merge_request.ci_wait_ms > pr-merge-ci-gate#AC-1 valid values are read from 'ci_wait_ms 60000'"
      - "integrations/specsmd/src/git/config/pr-merge-config.test.ts::merge_request.require_ci and merge_request.ci_wait_ms > pr-merge-ci-gate#AC-1 valid values are read from 'ci_wait_ms 1'"
      - "integrations/specsmd/src/git/config/pr-merge-config.test.ts::merge_request.require_ci and merge_request.ci_wait_ms > pr-merge-ci-gate#AC-1 valid values are read from 'both keys with the size limits'"
      - "integrations/specsmd/src/git/config/pr-merge-config.test.ts::merge_request.require_ci and merge_request.ci_wait_ms > pr-merge-ci-gate#AC-1 an invalid value is refused with exit 7 naming the key: 'require_ci as the text true'"
      - "integrations/specsmd/src/git/config/pr-merge-config.test.ts::merge_request.require_ci and merge_request.ci_wait_ms > pr-merge-ci-gate#AC-1 an invalid value is refused with exit 7 naming the key: 'require_ci as yes'"
      - "integrations/specsmd/src/git/config/pr-merge-config.test.ts::merge_request.require_ci and merge_request.ci_wait_ms > pr-merge-ci-gate#AC-1 an invalid value is refused with exit 7 naming the key: 'require_ci as 1'"
      - "integrations/specsmd/src/git/config/pr-merge-config.test.ts::merge_request.require_ci and merge_request.ci_wait_ms > pr-merge-ci-gate#AC-1 an invalid value is refused with exit 7 naming the key: 'require_ci as 0'"
      - "integrations/specsmd/src/git/config/pr-merge-config.test.ts::merge_request.require_ci and merge_request.ci_wait_ms > pr-merge-ci-gate#AC-1 an invalid value is refused with exit 7 naming the key: 'require_ci as null'"
      - "integrations/specsmd/src/git/config/pr-merge-config.test.ts::merge_request.require_ci and merge_request.ci_wait_ms > pr-merge-ci-gate#AC-1 an invalid value is refused with exit 7 naming the key: 'require_ci as a list'"
      - "integrations/specsmd/src/git/config/pr-merge-config.test.ts::merge_request.require_ci and merge_request.ci_wait_ms > pr-merge-ci-gate#AC-1 an invalid value is refused with exit 7 naming the key: 'ci_wait_ms as 0'"
      - "integrations/specsmd/src/git/config/pr-merge-config.test.ts::merge_request.require_ci and merge_request.ci_wait_ms > pr-merge-ci-gate#AC-1 an invalid value is refused with exit 7 naming the key: 'ci_wait_ms as -1000'"
      - "integrations/specsmd/src/git/config/pr-merge-config.test.ts::merge_request.require_ci and merge_request.ci_wait_ms > pr-merge-ci-gate#AC-1 an invalid value is refused with exit 7 naming the key: 'ci_wait_ms as 1.5'"
      - "integrations/specsmd/src/git/config/pr-merge-config.test.ts::merge_request.require_ci and merge_request.ci_wait_ms > pr-merge-ci-gate#AC-1 an invalid value is refused with exit 7 naming the key: 'ci_wait_ms as text'"
      - "integrations/specsmd/src/git/config/pr-merge-config.test.ts::merge_request.require_ci and merge_request.ci_wait_ms > pr-merge-ci-gate#AC-1 an invalid value is refused with exit 7 naming the key: 'ci_wait_ms as true'"
      - "integrations/specsmd/src/git/config/pr-merge-config.test.ts::merge_request.require_ci and merge_request.ci_wait_ms > pr-merge-ci-gate#AC-1 an invalid value is refused with exit 7 naming the key: 'ci_wait_ms as null'"
      - "integrations/specsmd/src/git/config/pr-merge-config.test.ts::merge_request.require_ci and merge_request.ci_wait_ms > pr-merge-ci-gate#AC-1 pr merge with an invalid merge_request.ci_wait_ms exits 7 naming the key before any pr_tool call"
  "pr-merge-ci-gate#AC-2":
    tests:
      - "integrations/specsmd/src/git/commands/pr-merge-ci.test.ts::CI gate: failing checks > pr-merge-ci-gate#AC-2 a check in state 'FAILURE' stops the merge with exit 3 naming the check"
      - "integrations/specsmd/src/git/commands/pr-merge-ci.test.ts::CI gate: failing checks > pr-merge-ci-gate#AC-2 a check in state 'CANCELLED' stops the merge with exit 3 naming the check"
      - "integrations/specsmd/src/git/commands/pr-merge-ci.test.ts::CI gate: failing checks > pr-merge-ci-gate#AC-2 a check in state 'TIMED_OUT' stops the merge with exit 3 naming the check"
      - "integrations/specsmd/src/git/commands/pr-merge-ci.test.ts::CI gate: failing checks > pr-merge-ci-gate#AC-2 a check in state 'ACTION_REQUIRED' stops the merge with exit 3 naming the check"
      - "integrations/specsmd/src/git/commands/pr-merge-ci.test.ts::CI gate: failing checks > pr-merge-ci-gate#AC-2 a check in state 'cancelled' stops the merge with exit 3 naming the check"
      - "integrations/specsmd/src/git/commands/pr-merge-ci.test.ts::CI gate: failing checks > pr-merge-ci-gate#AC-2 a check in state 'STARTUP_FAILURE' stops the merge with exit 3 naming the check"
      - "integrations/specsmd/src/git/commands/pr-merge-ci.test.ts::CI gate: failing checks > pr-merge-ci-gate#AC-2 a failing check stops the merge also with require_ci false"
      - "integrations/specsmd/src/git/commands/pr-merge-ci.test.ts::CI gate: failing checks > pr-merge-ci-gate#AC-2 a check that fails after pending polls stops the merge naming it"
  "pr-merge-ci-gate#AC-3":
    tests:
      - "integrations/specsmd/src/git/commands/pr-merge-ci.test.ts::CI gate: pending checks > pr-merge-ci-gate#AC-3 pending checks are polled at intervals of at least 10000 ms and the merge runs once they succeed"
      - "integrations/specsmd/src/git/commands/pr-merge-ci.test.ts::CI gate: pending checks > pr-merge-ci-gate#AC-3 checks still pending when ci_wait_ms elapses stop the merge with exit 3 naming the pending checks"
      - "integrations/specsmd/src/git/commands/pr-merge-ci.test.ts::CI gate: pending checks > pr-merge-ci-gate#AC-3 the dry run never polls and reports pending checks as a failed condition"
      - "integrations/specsmd/src/git/commands/pr-merge-ci.test.ts::CI gate: pending checks > pr-merge-ci-gate#AC-3 property: for any sequence of pending results, polls are at least 10000 ms apart and the wait ends at the first poll whose elapsed time is not less than ci_wait_ms"
  "pr-merge-ci-gate#AC-4":
    tests:
      - "integrations/specsmd/src/git/commands/pr-merge-ci.test.ts::CI gate: no checks > pr-merge-ci-gate#AC-4 'no checks reported' with require_ci true stops the merge with exit 3 naming merge_request.require_ci"
      - "integrations/specsmd/src/git/commands/pr-merge-ci.test.ts::CI gate: no checks > pr-merge-ci-gate#AC-4 'an empty check list' with require_ci true stops the merge with exit 3 naming merge_request.require_ci"
      - "integrations/specsmd/src/git/commands/pr-merge-ci.test.ts::CI gate: no checks > pr-merge-ci-gate#AC-4 no checks with the default require_ci stops the merge naming merge_request.require_ci"
      - "integrations/specsmd/src/git/commands/pr-merge-ci.test.ts::CI gate: no checks > pr-merge-ci-gate#AC-4 'no checks reported' with require_ci false satisfies the gate and the merge runs"
      - "integrations/specsmd/src/git/commands/pr-merge-ci.test.ts::CI gate: no checks > pr-merge-ci-gate#AC-4 'an empty check list' with require_ci false satisfies the gate and the merge runs"
  "pr-merge-ci-gate#AC-5":
    tests:
      - "integrations/specsmd/src/git/commands/pr-merge-ci.test.ts::CI gate: passing checks > pr-merge-ci-gate#AC-5 checks in state 'success' satisfy the gate and the merge runs"
      - "integrations/specsmd/src/git/commands/pr-merge-ci.test.ts::CI gate: passing checks > pr-merge-ci-gate#AC-5 checks in state 'skipped' satisfy the gate and the merge runs"
      - "integrations/specsmd/src/git/commands/pr-merge-ci.test.ts::CI gate: passing checks > pr-merge-ci-gate#AC-5 checks in state 'neutral' satisfy the gate and the merge runs"
      - "integrations/specsmd/src/git/commands/pr-merge-ci.test.ts::CI gate: passing checks > pr-merge-ci-gate#AC-5 checks in state 'success, skipped and neutral' satisfy the gate and the merge runs"
      - "integrations/specsmd/src/git/commands/pr-merge-ci.test.ts::CI gate: passing checks > pr-merge-ci-gate#AC-5 checks in state 'lower-case success and neutral' satisfy the gate and the merge runs"
  "pr-merge-ci-gate#AC-6":
    tests:
      - "integrations/specsmd/src/git/config/pr-merge-config.test.ts::merge_request.require_ci of the committed memory-bank/git.yaml > pr-merge-ci-gate#AC-6 the committed file sets merge_request.require_ci to false and the loader reads it"
      - "integrations/specsmd/src/git/config/pr-merge-config.test.ts::merge_request.require_ci of the committed memory-bank/git.yaml > pr-merge-ci-gate#AC-6 the require_ci key carries a bilingual comment, English line first and Russian line second"
  "publish-merge-failure-report#AC-1":
    tests:
      - "integrations/specsmd/src/git/commands/publish-rerun.test.ts::publish --confirm failure report > publish-merge-failure-report#AC-1 a rejected push exits 1 and prints the finished steps, the failed push with the git error and the remaining commands"
      - "integrations/specsmd/src/git/commands/publish-rerun.test.ts::publish --confirm failure report > publish-merge-failure-report#AC-1 a failed create exits 1 and prints the finished push, the failed create with the pr_tool error and the remaining commands"
      - "integrations/specsmd/src/git/commands/publish-rerun.test.ts::publish --confirm failure report > publish-merge-failure-report#AC-1 a failed second create of a release prints the URL of the MR/PR that exists"
      - "integrations/specsmd/src/git/commands/pr-merge.test.ts::pr merge failure report > publish-merge-failure-report#AC-1 a failed merge call exits 1 and prints the finished steps, the failed step with the pr_tool error, the MR/PR URL and the remaining commands"
  "publish-merge-failure-report#AC-2":
    tests:
      - "integrations/specsmd/src/git/commands/publish-rerun.test.ts::publish --confirm failure report > publish-merge-failure-report#AC-2 after a failed create the runner saw one create call, no other flags and no close, edit or rebase call, and no force push"
      - "integrations/specsmd/src/git/commands/pr-merge.test.ts::pr merge failure report > publish-merge-failure-report#AC-2 after a failed merge the runner saw one merge call with the same flags and no close, edit or rebase call, and the MR/PR stays open"
  "publish-merge-failure-report#AC-3":
    tests:
      - "integrations/specsmd/src/git/commands/publish-rerun.test.ts::publish --confirm re-run > publish-merge-failure-report#AC-3 a re-run with the topic pushed at the same commit and an open MR/PR pushes nothing and creates no second MR/PR"
      - "integrations/specsmd/src/git/commands/publish-rerun.test.ts::publish --confirm re-run > publish-merge-failure-report#AC-3 an open MR/PR that already exists for the pushed topic is found and no create call is made"
      - "integrations/specsmd/src/git/commands/publish-rerun.test.ts::publish --confirm re-run > publish-merge-failure-report#AC-3 a re-run after a failed create opens the MR/PR once and exits 0"
  "publish-merge-failure-report#AC-4":
    tests:
      - "integrations/specsmd/src/git/commands/publish-rerun.test.ts::publish --confirm re-run > publish-merge-failure-report#AC-4 a re-run with a diverged remote topic branch fails without force and leaves the remote unchanged"
  "worker-role-refusal#AC-1":
    tests:
      - "integrations/specsmd/src/git/commands/role-refusal.test.ts::worker role refusal of publish --confirm and pr merge --confirm > worker-role-refusal#AC-1 'publish --intent' --confirm under AIDLC_ROLE=worker exits 3 before any pr_tool call, git side effect or file write"
      - "integrations/specsmd/src/git/commands/role-refusal.test.ts::worker role refusal of publish --confirm and pr merge --confirm > worker-role-refusal#AC-1 'publish --release' --confirm under AIDLC_ROLE=worker exits 3 before any pr_tool call, git side effect or file write"
      - "integrations/specsmd/src/git/commands/role-refusal.test.ts::worker role refusal of publish --confirm and pr merge --confirm > worker-role-refusal#AC-1 'publish --hotfix' --confirm under AIDLC_ROLE=worker exits 3 before any pr_tool call, git side effect or file write"
      - "integrations/specsmd/src/git/commands/role-refusal.test.ts::worker role refusal of publish --confirm and pr merge --confirm > worker-role-refusal#AC-1 'pr merge --intent' --confirm under AIDLC_ROLE=worker exits 3 before any pr_tool call, git side effect or file write"
      - "integrations/specsmd/src/git/commands/role-refusal.test.ts::worker role refusal of publish --confirm and pr merge --confirm > worker-role-refusal#AC-1 the refusal comes before any repository read: outside a git repository every command still gets the worker-role refusal"
      - "integrations/specsmd/src/git/commands/role-refusal.test.ts::worker role refusal of publish --confirm and pr merge --confirm > worker-role-refusal#AC-1 property: for any AIDLC_ROLE that is non-empty and not exactly coordinator, publish --confirm and pr merge --confirm exit 3 before any runner call"
  "worker-role-refusal#AC-2":
    tests:
      - "integrations/specsmd/src/git/commands/role-refusal.test.ts::dry runs under a worker role > worker-role-refusal#AC-2 the dry runs of publish for an intent, a release and a hotfix and of pr merge exit 0 under a worker role and change nothing"
  "worker-role-refusal#AC-3":
    tests:
      - "integrations/specsmd/src/git/commands/role-refusal.test.ts::roles that are not refused > worker-role-refusal#AC-3 with 'AIDLC_ROLE=coordinator' publish --confirm and pr merge --confirm are not refused"
      - "integrations/specsmd/src/git/commands/role-refusal.test.ts::roles that are not refused > worker-role-refusal#AC-3 with 'an unset AIDLC_ROLE' publish --confirm and pr merge --confirm are not refused"
properties:
  - { ref: "pr-merge-command#AC-5", test: "integrations/specsmd/src/git/commands/pr-merge.test.ts::pr merge --confirm when every check holds > pr-merge-command#AC-5 property: for any MR/PR number and head SHA, with gh and glab, the merge argv holds none of --admin, --auto, --squash, --rebase, --delete-branch" }
  - { ref: "pr-merge-ci-gate#AC-3", test: "integrations/specsmd/src/git/commands/pr-merge-ci.test.ts::CI gate: pending checks > pr-merge-ci-gate#AC-3 property: for any sequence of pending results, polls are at least 10000 ms apart and the wait ends at the first poll whose elapsed time is not less than ci_wait_ms" }
  - { ref: "worker-role-refusal#AC-1", test: "integrations/specsmd/src/git/commands/role-refusal.test.ts::worker role refusal of publish --confirm and pr merge --confirm > worker-role-refusal#AC-1 property: for any AIDLC_ROLE that is non-empty and not exactly coordinator, publish --confirm and pr merge --confirm exit 3 before any runner call" }
extensions:
  "f-99349ae0ef29": { tests: ["integrations/specsmd/src/git/commands/publish-fix-pass.test.ts::publish --confirm failure report with an open MR/PR > f-99349ae0ef29 publish-merge-failure-report#AC-1 a re-run stopped at the push of a diverged topic branch prints the URL of the open MR/PR"], epoch: 2 }
  "f-002a8c2c0d41": { tests: ["integrations/specsmd/src/git/commands/pr-merge-fix-pass.test.ts::pr merge --confirm read failure report > f-002a8c2c0d41 publish-merge-failure-report#AC-1 a failed pr checks read after the list call found #7 exits 1 and the report names the URL of #7"], epoch: 2 }
```

## Properties

- `pr-merge-command#AC-5`: For any MR/PR number and head SHA, and for `pr_tool` `gh` and `glab`, the merge argument
  vector SHALL contain none of `--admin`, `--auto`, `--squash`, `--rebase`, `--delete-branch` (also not as
  `--flag=value`) and SHALL equal the exact contract shape -
  `integrations/specsmd/src/git/commands/pr-merge.test.ts::pr merge --confirm when every check holds > pr-merge-command#AC-5 property: for any MR/PR number and head SHA, with gh and glab, the merge argv holds none of --admin, --auto, --squash, --rebase, --delete-branch`;
  generator: tool in {gh, glab}, MR/PR number 1..999999, a new pushed commit with a passing suite result per run (the
  head SHA), 10 runs.
- `pr-merge-ci-gate#AC-3`: For any sequence of pending results, the intervals between consecutive polls SHALL be at
  least 10 000 ms, no poll before the last SHALL have an elapsed time of `ci_wait_ms` or more, and a wait that ends on a
  pending poll SHALL end at the first poll whose elapsed time is not less than `ci_wait_ms` (exit 3, no merge). A
  successful poll reached before that SHALL merge once -
  `integrations/specsmd/src/git/commands/pr-merge-ci.test.ts::CI gate: pending checks > pr-merge-ci-gate#AC-3 property: for any sequence of pending results, polls are at least 10000 ms apart and the wait ends at the first poll whose elapsed time is not less than ci_wait_ms`;
  generator: 0..8 pending polls before a successful one, `ci_wait_ms` 1..100000, pending state in {PENDING,
  IN_PROGRESS, QUEUED, WAITING, REQUESTED, EXPECTED}, 20 runs.
- `worker-role-refusal#AC-1`: For any `AIDLC_ROLE` value that is non-empty and not exactly `coordinator`,
  `publish --confirm` and `pr merge --confirm` SHALL be refused with exit 3 before any runner call and with the remote
  unchanged -
  `integrations/specsmd/src/git/commands/role-refusal.test.ts::worker role refusal of publish --confirm and pr merge --confirm > worker-role-refusal#AC-1 property: for any AIDLC_ROLE that is non-empty and not exactly coordinator, publish --confirm and pr merge --confirm exit 3 before any runner call`;
  generator: near-miss values of `coordinator` (case, blanks), `worker`, `bolt-worker`, a single blank and arbitrary
  strings of 1..16 characters, 25 runs.

## Manual Criteria

none

## Extensions

- `f-99349ae0ef29` (epoch 2): publish failure before the MR/PR step reports 'MR/PR: none' while one is open -
  `integrations/specsmd/src/git/commands/publish-fix-pass.test.ts::publish --confirm failure report with an open MR/PR > f-99349ae0ef29 publish-merge-failure-report#AC-1 a re-run stopped at the push of a diverged topic branch prints the URL of the open MR/PR`
- `f-002a8c2c0d41` (epoch 2): pr merge read failure after the MR/PR was found omits its URL from the report -
  `integrations/specsmd/src/git/commands/pr-merge-fix-pass.test.ts::pr merge --confirm read failure report > f-002a8c2c0d41 publish-merge-failure-report#AC-1 a failed pr checks read after the list call found #7 exits 1 and the report names the URL of #7`
