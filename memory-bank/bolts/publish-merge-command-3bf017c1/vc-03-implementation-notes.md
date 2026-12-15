---
stage: implement
bolt: publish-merge-command-3bf017c1
created: 2026-12-15T20:30:00Z
---

# Implementation Notes - publish-merge

## Summary

`aidlc-git pr merge --intent <id> [--confirm]` is new: it evaluates five ordered preconditions pinned to the head SHA
of the single open MR/PR (one open MR/PR from topic to target, head equal to the local and the remote topic tip, a
passing suite result of that SHA, mergeable, CI gate) and with `--confirm` runs one merge call of `pr_tool`. `publish
--confirm` became re-runnable (skips pushes the remote already holds, does not create an MR/PR that is already open)
and both commands stop on a failed step with the shared report lines `finished:`, `failed:`, `MR/PR:`, `remaining:`.
Both `--confirm` forms are refused under a worker role as their first step. The five new locked test files and
`merge-request-limit.test.ts` pass (6 files, 123 tests).

## Files Changed

- [x] `integrations/specsmd/src/git/finish/pr-merge.ts` (new) - `pr_tool` call shapes (open MR/PR list, checks, view,
  merge) for gh and glab with unified JSON reading, `git ls-remote` reading of exact remote refs, the ordered
  precondition evaluation, the CI gate with polling, and the merge call with its failure report.
- [x] `integrations/specsmd/src/git/finish/delivery-report.ts` (new) - `PrRunner` seam type and the default runner
  (real program, no shell), the report format and `DeliveryStepError` (exit 1), the process error text, and the
  worker-role refusal (`RefusalError`, exit 3) built on `isWorkerRole` / `workerRoleText`.
- [x] `integrations/specsmd/src/git/commands/pr.ts` - adds the `pr merge` subcommand (`--intent` required,
  `--confirm`): role refusal, configuration, intent git block, topic/target validation, dry-run text with the state of
  every precondition and the formatted merge command, success text with URL and merge commit.
- [x] `integrations/specsmd/src/git/commands/publish.ts` - role refusal first under `--confirm`; step runner rewritten:
  one `git ls-remote` of the source branch (and tag), skip of a push whose remote ref equals the local ref, open MR/PR
  query before each create only when the source branch existed on the remote before the run, `pr_tool` calls through
  `deps.prRunner`, failures reported through `DeliveryStepError`. `PublishStepError` was removed (no other user).
- [x] `integrations/specsmd/src/git/finish/publish-plan.ts` - gains `isGlabTool` and `assertPrTool` (moved from
  `publish.ts`, shared with `pr merge`).
- [x] `integrations/specsmd/src/git/commands/start-context.ts` - `GitCliDeps` gains `prRunner` and `sleep`; `now` is
  documented as the clock of the CI wait.
- [x] `integrations/specsmd/src/git/config/config.ts` - `MergeRequestRules` and the defaults gain `require_ci` (true)
  and `ci_wait_ms` (1800000); the loader accepts both keys, refuses a non-boolean `require_ci` and a non-positive or
  non-integer `ci_wait_ms` with the key path (exit 7).
- [x] `memory-bank/git.yaml` - `merge_request.require_ci: false` with an `# EN:` / `# RU:` comment above the key.

## Decisions

- **Precondition order and stop rule**: list, head (local tip first, then remote tip read with `git ls-remote` so a
  stale remote-tracking ref cannot pass), suite result (`readSuiteResult` of the common git dir), mergeable, CI. With
  `--confirm` the first failure is a `RefusalError` (exit 3) and later checks are not evaluated; the dry run evaluates
  every check it can, marks checks that need the single MR/PR as not checked, prints all states and exits 3 when any
  failed.
- **Suite refusal text**: missing, failed or skipped results and results of another commit are refused; the message
  names `aidlc-git intent finish --intent <id>`; no suite command is started.
- **CI gate**: states are classified case-insensitively per the plan mapping; failing checks stop also with
  `require_ci: false`; the clock start is taken before the first poll, a poll whose elapsed time is at least
  `ci_wait_ms` ends the wait, otherwise the sleeper is called with 10000 ms. The dry run reads once and never sleeps.
- **glab reads**: the plan fixes only the glab merge call. List uses `mr list --source-branch --target-branch --output
  json` (fields `iid`, `web_url`, `sha`, mergeability from `has_conflicts` / `detailed_merge_status` /
  `merge_status`), checks use the jobs of `ci get --branch <topic> --output json` (gitlab statuses `created`,
  `preparing`, `running`, `scheduled`, `waiting_for_resource` count as pending and `manual` as passing), view uses `mr
  view --output json` (`web_url`, `merge_commit_sha`).
- **Read failures**: a failed or unreadable `pr_tool` list/checks call or a failed `git ls-remote` is reported as a
  failed step (exit 1) with the report lines, not as a precondition refusal. A failed view after a successful merge
  does not fail the command; the merge commit is printed as unknown.
- **Report content**: `failed:` carries the formatted command and the exit status with every non-empty stderr line
  (a rejected push names the hook message, not only the last git line); `remaining:` lists the failed command and the
  ones after it for `publish`, and the `aidlc-git pr merge --intent <id> --confirm` re-run for `pr merge`; `MR/PR:` is
  the URL printed by a successful create, the URL of an open MR/PR found by the re-run query, or the MR/PR of the
  merge, otherwise `none`.
- **Re-run safety of publish**: the open MR/PR query runs only when the source branch existed on the remote before
  the run and only after the push steps, so a rejected push stops before any `pr_tool` call. A tag push is skipped when
  the remote tag object equals the local tag object. No call carries force, rebase, close or edit.
- **Worker role**: the refusal is the first statement inside the refusal wrapper of both commands, before argument
  selection, repository root lookup and configuration loading, so it also applies outside a repository.

## Deviations

- `assertPrTool` moved from `commands/publish.ts` to `finish/publish-plan.ts` and `PublishStepError` was replaced by
  the shared `DeliveryStepError`; both stay within the files the plan names. The failure message of `publish` changed
  from one line to a summary line plus the four report lines.

## Conflicts Raised

None

## Green Gate

- Last green report: none yet (the gate is run by the orchestrator)
- Attempts in this round: 0

## Dependencies Added

None

## Developer Notes

- Validation run in this session: `npx vitest run` of `pr-merge.test.ts`, `pr-merge-ci.test.ts`,
  `publish-rerun.test.ts`, `role-refusal.test.ts`, `pr-merge-config.test.ts`, `merge-request-limit.test.ts` (6 files,
  123 tests passed); `src/git/config`, `cli.test.ts`, `cli-findings.test.ts`, `publish-plan.test.ts`, `pr.test.ts`,
  `hardening-literals.test.ts` (13 files, 249 tests passed); `npm run typecheck` and `npm run lint` clean.
- `publish.test.ts` and `hardening-publish.test.ts` run their CLI calls with the inherited process environment. In
  this session the process carries `AIDLC_ROLE=worker`, so their 25 `--confirm` cases end in the worker-role refusal
  (every failure message is that refusal). The gate removes the worker markers from the test process
  (`gateChildEnv` of `src/gate/tests/run-step.ts`), where these cases run under a developer environment; they were not
  observed passing in this session.
- Prettier (`format:check`) is outside the permission profile of this session and was not run; long lines were
  wrapped by hand.

## Fix pass 1

Findings fixed: `f-99349ae0ef29` and `f-002a8c2c0d41` (story `publish-merge-failure-report`, AC-1). Repro tests:
`src/git/commands/publish-fix-pass.test.ts` and `src/git/commands/pr-merge-fix-pass.test.ts` (unchanged).

### Files changed

- `integrations/specsmd/src/git/commands/publish.ts`: `runSteps` builds the stop report through an asynchronous
  helper that, before the `DeliveryStepError` is created, looks up the open MR/PR of the source to each target of the
  `merge-request` steps when no MR/PR URL is known yet and the source branch was on the remote before the run. The
  lookup uses `listOpenMergeRequests` with the same runner (`deps.prRunner` or the default) and the same list call
  shape as the re-run check; the first open MR/PR found sets the `MR/PR:` line.
- `integrations/specsmd/src/git/finish/pr-merge.ts`: `Conditions` gains a `url` field set by `evaluate` right after
  the list call returned exactly one open MR/PR; `readFailure` passes it as `url` of the `DeliveryStepError`, so a
  later failed read (head, CI checks) names that MR/PR.

### Decisions

- The lookup is read-only and makes each list call at most once per run: targets already listed by the re-run check
  are recorded and skipped, so a failed list call or a create after an empty list is not followed by a second list
  call for the same target. No retries, no writes.
- Any failure of the lookup ends the lookup silently; the report keeps the original failed step and error, with
  `MR/PR: none`.
- No lookup is made when the remote refs could not be read (the remote state is unknown) or when the source branch
  did not exist on the remote before the run (no MR/PR can be open from it).
- With several targets (release, hotfix) the `MR/PR:` line names the first open MR/PR found in step order, since the
  report carries one URL.

### Validation

- `npx vitest run` on `publish-fix-pass.test.ts`, `pr-merge-fix-pass.test.ts`, `publish-rerun.test.ts`,
  `pr-merge.test.ts`, `pr-merge-ci.test.ts`, `role-refusal.test.ts`, `publish.test.ts`, `hardening-publish.test.ts`:
  8 files, 107 tests, 82 passed, 25 failed. The 25 failures are the `--confirm` cases of `publish.test.ts` and
  `hardening-publish.test.ts` ending in the worker-role refusal, because the session keeps `AIDLC_ROLE=worker`
  (unsetting it is outside the permission profile). Both repro tests pass.
- `npm run typecheck -w integrations/specsmd` and `npm run lint -w integrations/specsmd`: clean.
- Dependencies added: none.
