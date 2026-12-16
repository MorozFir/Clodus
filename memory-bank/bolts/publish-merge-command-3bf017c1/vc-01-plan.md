---
stage: plan
bolt: publish-merge-command-3bf017c1
created: 2026-12-15T17:20:00Z
---

# Plan - publish-merge

## Objective

Add `aidlc-git pr merge --intent <id> [--confirm]` (preconditions pinned to the verified head SHA, CI gate from
`merge_request.require_ci` / `ci_wait_ms`), a shared stop-and-report format for `publish --confirm` and `pr merge
--confirm`, a re-runnable `publish --confirm` that creates no second MR/PR, and the refusal of `publish --confirm` and
`pr merge --confirm` under a worker role. Stories: pr-merge-command, pr-merge-ci-gate, publish-merge-failure-report,
worker-role-refusal.

## Criteria

### pr-merge-command

- `pr-merge-command#AC-1`: Without `--confirm` the command prints the preconditions with their state and the exact `pr_tool` merge command, makes no remote write and exits 0 when all preconditions hold, non-zero otherwise.
- `pr-merge-command#AC-2`: With `--confirm` it checks in order: exactly one open MR/PR from `topic_branch` to `target_branch` of the intent; its head SHA equals the local topic tip and the remote topic tip; a passing suite result exists for that SHA in `<git-common-dir>/aidlc/suite-results/<sha>.json`; the MR/PR is mergeable without conflicts; the CI gate (story `pr-merge-ci-gate`) holds. The first failed check stops the command with a non-zero exit and names the check.
- `pr-merge-command#AC-3`: A missing suite result is refused with a message that names `aidlc-git intent finish` as the command that produces it; the command does not run the suite itself.
- `pr-merge-command#AC-4`: When all checks hold it runs `gh pr merge <number> --merge --match-head-commit <sha>` (`glab mr merge` equivalent for `pr_tool: glab`) and prints the MR/PR URL and the merge commit.
- `pr-merge-command#AC-5`: The argument vector of the merge call never contains `--admin`, `--auto`, `--squash`, `--rebase` or `--delete-branch`.
- `pr-merge-command#AC-6`: An intent without a `git:` block, an unknown intent id or a target equal to the topic branch is refused before any `pr_tool` call.
- Edge cases: `none`

### pr-merge-ci-gate

- `pr-merge-ci-gate#AC-1`: `merge_request.require_ci` (boolean, default `true`) and `merge_request.ci_wait_ms` (positive integer, default `1800000`) are loaded and validated; an invalid value is refused with the key name.
- `pr-merge-ci-gate#AC-2`: A check with conclusion failure, cancelled, timed out or action required stops the merge with a non-zero exit that names the check.
- `pr-merge-ci-gate#AC-3`: Pending checks are polled with an interval of at least 10 s until all finish or `ci_wait_ms` elapses; elapsed time stops the merge and names the pending checks.
- `pr-merge-ci-gate#AC-4`: No checks with `require_ci: true` stops the merge and names the key; no checks with `require_ci: false` satisfies the gate.
- `pr-merge-ci-gate#AC-5`: All checks successful (or skipped / neutral) satisfies the gate.
- `pr-merge-ci-gate#AC-6`: `memory-bank/git.yaml` of this project sets `require_ci: false` with a bilingual comment.
- Edge cases: `none`

### publish-merge-failure-report

- `publish-merge-failure-report#AC-1`: A failure of `publish --confirm` or `pr merge --confirm` exits non-zero and prints the finished steps, the failed step with the `pr_tool`/git error, the MR/PR URL when it exists and the remaining commands.
- `publish-merge-failure-report#AC-2`: No command retries with other flags, force-pushes, rebases, closes or edits the MR/PR after a failure; the MR/PR stays open.
- `publish-merge-failure-report#AC-3`: Re-running `publish --intent --confirm` when the topic branch is already pushed at the same commit and an open MR/PR from topic to target exists skips those steps and creates no second MR/PR.
- `publish-merge-failure-report#AC-4`: Re-running `publish --intent --confirm` when the remote topic branch differs from the local tip by a non-fast-forward fails without force.
- Edge cases: `none`

### worker-role-refusal

- `worker-role-refusal#AC-1`: `aidlc-git publish --confirm` (intent, release, hotfix) and `aidlc-git pr merge --confirm` under a worker role (`isWorkerRole` of `AIDLC_ROLE`) exit with the worker-role refusal before any git or `pr_tool` call and before any file write.
- `worker-role-refusal#AC-2`: The dry-run forms without `--confirm` stay available under a worker role.
- `worker-role-refusal#AC-3`: `AIDLC_ROLE=coordinator` and an unset `AIDLC_ROLE` are not refused.
- Edge cases: `none`

## Scope

Profile: `ts`

- `production_globs`: `integrations/specsmd/src/**/*.ts` (profile default); the bolt writes only `integrations/specsmd/src/git/**` (new `finish/pr-merge.ts`, `finish/delivery-report.ts`; changed `commands/pr.ts`, `commands/publish.ts`, `commands/start-context.ts`, `finish/publish-plan.ts`, `config/config.ts`) and `memory-bank/git.yaml`.
- `test_globs`: profile defaults (`**/*.test.ts`, `**/test-helpers.*`, `integrations/specsmd/test/**`, `vitest.config.*`).
- `stub_files`: none. Tests drive the commands through `runGitCli` and import no new module, so the red failures are assertion failures of the missing behaviour (unknown subcommand `merge`, unknown config key, no refusal). The injectable seams are fields of `GitCliDeps` added by the implementation (see below); the tests pass them as object properties, which needs no stub.
- Public interfaces touched:
  - CLI: new `aidlc-git pr merge --intent <id> [--confirm]`; changed `aidlc-git publish --confirm` (re-run, report, role refusal).
  - Config `memory-bank/git.yaml`: `merge_request.require_ci` (bool, default true), `merge_request.ci_wait_ms` (positive integer, default 1800000); `MergeRequestRules` gains both fields.
  - `GitCliDeps` (injection): `prRunner?: (argv, { cwd }) => Promise<{ status, stdout, stderr }>` handles every call whose program is the configured `pr_tool` (default: `exec`); `sleep?: (ms) => Promise<void>`; existing `now?: () => Date` is the clock of the CI wait. Git calls always use real git (tests use a bare local remote).
  - `pr_tool` call shapes (gh): list `pr list --head <topic> --base <target> --state open --json number,url,headRefOid,mergeable` (JSON array); checks `pr checks <number> --json name,state` (JSON array, non-zero exit allowed with JSON on stdout, exit 1 with stderr `no checks reported` and empty stdout means none); view `pr view <number> --json url,mergeCommit`; merge `pr merge <number> --merge --match-head-commit <sha>`. glab: `mr merge <iid> --sha <sha> --yes`.
  - Check state mapping (gh `state`, case-insensitive): success, skipped, neutral = ok; pending, in_progress, queued, waiting, requested, expected = pending; any other value (failure, cancelled, timed_out, action_required, startup_failure, stale, error) = failing. `mergeable` `MERGEABLE` holds; anything else (CONFLICTING, UNKNOWN) stops the merge.
  - CI poll: interval 10 000 ms (constant minimum), repeated until no pending check or `now() - start >= ci_wait_ms`; checks are evaluated also when `require_ci` is false (the key only decides the empty case); the dry run never polls and treats pending checks as a failed condition.
  - Exit codes: precondition refusal and worker-role refusal 3 (`RefusalError`), configuration 7, tool failure of the merge or of a publish step 1.
  - Report (shared by `publish` and `pr merge`): lines `finished:`, `failed:`, `MR/PR:`, `remaining:` on stderr.

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `pr-merge-command#AC-1` | pr-merge.test.ts :: dry run prints the preconditions and the merge command, calls no merge and exits 0; dry run exits 3 and names the failed precondition | |
| `pr-merge-command#AC-2` | pr-merge.test.ts :: confirm checks the preconditions in order (one test per precondition: no MR/PR, two MR/PRs, head differs from the local tip, head differs from the remote tip, no suite result, conflicting MR/PR, failing CI); the first failure stops and names the check | |
| `pr-merge-command#AC-3` | pr-merge.test.ts :: missing suite result names `aidlc-git intent finish` and runs no suite command; failed and skipped results are refused | |
| `pr-merge-command#AC-4` | pr-merge.test.ts :: all conditions hold: merge call `pr merge <n> --merge --match-head-commit <sha>`, URL and merge commit printed; glab form | |
| `pr-merge-command#AC-5` | pr-merge.test.ts :: merge argv holds none of the five forbidden flags (gh and glab, property over pr numbers and shas) | |
| `pr-merge-command#AC-6` | pr-merge.test.ts :: unknown intent, intent without `git:` block and target equal to topic are refused with no runner call | |
| `pr-merge-ci-gate#AC-1` | pr-merge-config.test.ts :: defaults, valid values, invalid values refused with the key name (exit 7) | |
| `pr-merge-ci-gate#AC-2` | pr-merge-ci.test.ts :: failure, cancelled, timed_out, action_required each stop the merge and name the check | |
| `pr-merge-ci-gate#AC-3` | pr-merge-ci.test.ts :: pending checks polled at intervals of at least 10 000 ms with a fake clock and sleeper; checks finishing later let the merge run; timeout stops and names the pending checks | |
| `pr-merge-ci-gate#AC-4` | pr-merge-ci.test.ts :: empty checks with `require_ci: true` name `merge_request.require_ci`; with `false` the merge runs | |
| `pr-merge-ci-gate#AC-5` | pr-merge-ci.test.ts :: success, skipped and neutral checks satisfy the gate | |
| `pr-merge-ci-gate#AC-6` | pr-merge-config.test.ts :: `memory-bank/git.yaml` of the repository loads with `require_ci: false` and carries a bilingual comment | |
| `publish-merge-failure-report#AC-1` | publish-rerun.test.ts, pr-merge.test.ts :: failed push, failed create and failed merge exit non-zero and print finished steps, failed step with error, URL, remaining commands | |
| `publish-merge-failure-report#AC-2` | publish-rerun.test.ts, pr-merge.test.ts :: after a failure the runner saw no second attempt, no `--force`, no close/edit/rebase call | |
| `publish-merge-failure-report#AC-3` | publish-rerun.test.ts :: second `publish --confirm` pushes nothing and creates no second MR/PR | |
| `publish-merge-failure-report#AC-4` | publish-rerun.test.ts :: diverged remote tip fails, no `--force`, remote unchanged | |
| `worker-role-refusal#AC-1` | role-refusal.test.ts :: publish intent/release/hotfix and `pr merge` with `--confirm` under a worker role exit 3 with no runner call, no git side effect, no new file | |
| `worker-role-refusal#AC-2` | role-refusal.test.ts :: dry-run forms succeed under a worker role | |
| `worker-role-refusal#AC-3` | role-refusal.test.ts :: `coordinator` and unset role are not refused | |

## Properties

- `pr-merge-command#AC-5`: For any MR/PR number and head SHA, and for `pr_tool` `gh` and `glab`, the merge argument vector SHALL contain none of `--admin`, `--auto`, `--squash`, `--rebase`, `--delete-branch`.
- `pr-merge-ci-gate#AC-3`: For any sequence of pending results, the intervals between consecutive polls SHALL be at least 10 000 ms and the total wait SHALL end at the first poll whose elapsed time is not less than `ci_wait_ms`.
- `worker-role-refusal#AC-1`: For any `AIDLC_ROLE` value that is non-empty and not exactly `coordinator`, `publish --confirm` and `pr merge --confirm` SHALL be refused with exit 3 before any runner call.

## Security Surface

- Entry points: CLI arguments `--intent`, `--confirm`; `memory-bank/git.yaml` (`pr_tool`, `merge_request.*`); `requirements.md` git block (topic and target branch); JSON output of `pr_tool` (untrusted text: check names, URLs, errors).
- Trust boundaries: `pr_tool` output and remote refs are untrusted; branch names from files are validated with `assertRefName`; the suite result file is read by full 40-hex commit id only.
- Sinks: `pr_tool` merge (remote write), `git push`, process execution without a shell (argument arrays), stderr/stdout reports. Printed `pr_tool` text is shown verbatim and never executed.
- Role gate: the `AIDLC_ROLE` refusal is the tool-level enforcement point of the worker restriction; it runs before any other read.

## Loop Settings

- Review: one review round after the green gate, at the end of the bolt (`loop.rule_version` 2 of the snapshot)
- `max_fix_passes`: 1 (project default, kept)
- Justification: public CLI interface with a remote write (merge) and a role boundary, 4 stories and 19 criteria, 4 production files; the default single fix pass is enough because a CP-C `fix` decision selects only confirmed load-bearing findings.

## Loop Overrides

none

## Prior Decisions

none (`memory-bank/standards/decision-index.md` not consulted for this unit: no entry matches CLI delivery commands).
