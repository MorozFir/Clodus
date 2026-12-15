---
stage: report
bolt: publish-merge-command-3bf017c1
created: 2026-12-15T21:10:00Z
---

# Verification Report - publish-merge

## Summary

- **Bolt**: publish-merge-command-3bf017c1
- **Base commit**: 821bc13906446fc454f090c90e0e96f2ec4cfc6f
- **Reviewed tree**: acd7a52814398e40aec4d7c13abb1a2a0d5e9d53
- **Review round**: 1 (fix passes used: 0 of 1)
- **Recommendation records**: CP-A (2026-12-15T17:13:32Z) and CP-B (2026-12-15T19:02:34Z), recorded by the coordinator with reason `review after bolt end`; no gate resumes, no conflicts
- **Last decision**: done (single-round)
- **Findings**: 15 OPEN, 0 FIXED, 1 REFUTED, 0 ACCEPTED (total 16: 0 critical, 0 high, 3 medium, 13 low)

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 16 | 2 | done | single-round |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 3 | fail; class timeout (gate command limit 600000 ms, full-suite collection under `-t`) | `verification/gates/red-0-1.json` |
| red | 0 | 2 | 3 | fail; 5 tests of class panic (rejected promise in `resolves`), 78 assertion | `verification/gates/red-0-2.json` |
| red | 0 | 3 | 0 | pass; 83 planned tests, all class assertion | `verification/gates/red-0-3.json` |
| green | 0 | 1 | 0 | pass (run by the coordinator, `AIDLC_ROLE` unset, command timeout 2700000 ms) | `verification/gates/green-0-1.json` |

- Changed-line coverage: 0.8922 (threshold 0.2); changed-branch coverage: see `verification/gates/green-0-1.json`
- Stability runs and flaky tests: none reported by the gate
- Mutation: not run (advisory, no command configured)
- Environment note: under `AIDLC_ROLE=worker` the 25 existing `--confirm` cases of `publish.test.ts` and `hardening-publish.test.ts` fail by design (new role refusal); the gate removes the variable before running tests and they pass there.

## Findings by Status

### OPEN

Load-bearing (`ac-not-met`, confirmed):

- f-99349ae0ef29 (medium): `publish --confirm` stopped at a push step prints `MR/PR: none` while an open MR/PR exists (`publish.ts:283`). Cause: the open MR/PR lookup runs only at a create step.
- f-002a8c2c0d41 (low): `pr merge` read failure after the MR/PR was found omits its URL from the report (`pr-merge.ts:602`).

Confirmed, not load-bearing:

- f-e0938552df37 (medium): glab CI gate takes the latest branch pipeline without pinning it to the head SHA (`pr-merge.ts:323`); gh path unaffected, no project uses glab.
- f-e2c8ca50fc5b (medium): no property test for the "no retry, force, rebase, close or edit" invariant (two example tests exist).
- f-7730ec9c52b3 (low): glab `detailed_merge_status` of a running pipeline is refused as not mergeable before the CI wait.
- f-10c348eb41b8 (low): failed-merge test asserts only that the `finished:` and `remaining:` lines exist.
- f-9e9dd8278712 (low): dry-run test does not observe the state markers; `/head/i` matches the merge command.

Unverified by refutation (single verdict `unverified`):

- f-aa25ae0efdc5 (medium): exit 0 of the merge call is reported as merged also when the pr_tool only queued it (merge queue, glab auto-merge).
- f-a816bb4dc52c (low): glab CI gate reads the branch pipeline, not the head SHA (same defect as f-e0938552df37).
- f-07aed9186415 (low), f-335719784a00 (low): head branch name matches same-named fork MR/PRs.

Not sent to triage (low):

- f-371824f62d87 (needs_decision): whether a precondition refusal of `pr merge --confirm` must carry the report lines. Implemented reading: only a failed tool call prints the report; a refusal prints one line naming the check (consistent with the plan exit-code split: 3 refusal, 1 tool failure).
- f-6ab2521dc0eb: failed view after a successful merge is reported as `merge commit: unknown (pr_tool did not report it)`.
- f-93425c50945c: `SuiteResultError` and git-dir errors of `pr merge --confirm` bypass the failure report.
- f-244bd567ed51: implementation notes claim the `pr merge` role refusal precedes argument parsing; `--intent` is read first.

### FIXED

None.

### REFUTED

- f-332ba09a7961 (low): `pr merge --confirm` is not covered by the hook human-only rule. Refuted as not required by the spec: the bolt scope is the tool-level refusal; the hook rule belongs to the parallel guard-rules unit.

### ACCEPTED

None yet; settlement at CP-C.

### Pre-existing

None.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 712 files | CP-B recommendation (coordinator) |

## Residual Risks

- glab paths (CI gate pinning, merge status mapping, auto-merge) are specified only by the merge call shape and are lightly tested; this project uses `gh`.
- Merge-queue targets: exit 0 of `gh pr merge` is trusted as a merge (f-aa25ae0efdc5).
- Fork MR/PRs with the same head branch name can be selected by the list call (f-07aed9186415, f-335719784a00).

## Manual Criteria

None.

## Recommendations for CP-C

1 - **Fix pass (recommended, one pass, `max_fix_passes` 1)**: f-99349ae0ef29 and f-002a8c2c0d41 (load-bearing `ac-not-met`, both about the MR/PR URL in the failure report; small, local change in `publish.ts` and `pr-merge.ts`).
2 - **Defer with follow-up**: f-aa25ae0efdc5 (read the MR/PR state after the merge call), f-e0938552df37 and f-a816bb4dc52c (glab head pinning), f-7730ec9c52b3, f-e2c8ca50fc5b, f-10c348eb41b8, f-9e9dd8278712, f-07aed9186415, f-335719784a00, f-6ab2521dc0eb, f-93425c50945c.
3 - **Accept (advisory)**: f-371824f62d87 with reading B recorded in the plan, f-244bd567ed51 (notes wording only).

## CP-C Options

1 - **Approve**: `aidlc-gate checkpoint --bolt publish-merge-command-3bf017c1 --name report --approved-by <human>`, then `aidlc-gate complete-check` and `bolt-complete.cjs`
2 - **Fix pass**: `aidlc-gate fix-pass --bolt publish-merge-command-3bf017c1 --finding f-99349ae0ef29,f-002a8c2c0d41 --approved-by <human>`
3 - **Accept**: `aidlc-gate finding accept --bolt publish-merge-command-3bf017c1 --finding <f-id> --kind accepted --rationale <text> --approved-by <human>`
4 - **Defer**: `aidlc-gate finding accept --bolt publish-merge-command-3bf017c1 --finding <f-id> --kind deferred --follow-up <text> --rationale <text> --approved-by <human>`
