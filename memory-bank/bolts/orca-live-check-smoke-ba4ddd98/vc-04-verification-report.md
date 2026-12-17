---
stage: report
bolt: orca-live-check-smoke-ba4ddd98
created: 2026-10-11T19:30:00Z
---

# Verification Report - orca-live-check

## Summary

- **Bolt**: orca-live-check-smoke-ba4ddd98
- **Base commit**: a6fea6f37979e28621c5a2d02a13498e81271ac0
- **Reviewed tree**: 5691ff4907a7950f22e3298ba3a91cf9454d461f (green-0-2)
- **Rounds**: 1 (extra rounds granted: 0)
- **Last decision**: done (clean)
- **Findings**: 0 OPEN, 0 FIXED, 1 REFUTED, 5 ACCEPTED (4 deferred, 1 accepted)

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 6 (low 4, info 2) | 0 | done | clean |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 3 | fail; 15 planned tests `missing` (ids lacked the repository prefix `integrations/specsmd/`) | `verification/gates/red-0-1.json` |
| red | 0 | 2 | 3 | fail; same cause, traceability ids had not yet been corrected | `verification/gates/red-0-2.json` |
| red | 0 | 3 | 0 | pass; 15 planned tests failed with class `assertion` | `verification/gates/red-0-3.json` |
| green | 0 | 1 | 3 | fail at step `test`: `git-hook-wrappers.test.ts` expected file mode 0755, the work tree had 0775 (umask 002); unrelated to the bolt, no diff, permissions corrected | `verification/gates/green-0-1.json` |
| green | 0 | 2 | 0 | pass; tamper, build, typecheck, lint, test, stability, coverage pass; mutation skipped | `verification/gates/green-0-2.json` |

- Changed-line coverage: 0.9298 (threshold 0.8)
- Stability runs: 3, flaky tests: none
- Mutation (advisory): not run
- Opt-in live run, `orca-provider-live-smoke#AC-1`: `AIDLC_GIT_LIVE_ORCA=1 npx vitest run integrations/specsmd/src/git/worktree/orca-live.test.ts` against Orca 1.4.224: 6 passed (the live test created a worktree through the provider, verified the parsed reply, the branch rename and the recorded path, removed it again; no worktree or branch left). Without the variable: 5 passed, 1 skipped.
- Live recordings of 2026-10-11: `live-evidence/worktree-create-reply.json` (reply of `orca worktree create --json`), `live-evidence/worktree-rm-reply.json` (`{"removed": true, "removing": true}`; the worktree directory was still present right after the reply and gone about 1 s later).

## Findings by Status

### OPEN

None.

### FIXED

None.

### REFUTED

- `f-f2a1b2015262` (low): Inception commit ignores a deleted bolt.md of the intent. Refuted by the gate in round 1: the behavior is not required by the stories.

### ACCEPTED

- `f-cfc9c85015ba` (low), accepted: the implementation notes denied the raised conflict and reported a lint error that was gone. The notes were corrected after the finding. Approved by Egor Morozov.
- `f-70aa239b13f8` (low), deferred: rerun reports "already integrated" while the record is uncommitted in the topic. Follow-up: extend `assertRecordCommitted` to the branch-gone rerun path. Approved by Egor Morozov.
- `f-8984115c3526` (low), deferred: branch-gone rerun reports `removed: true` without checking a leftover registered worktree. Follow-up: check for a leftover registered worktree. Approved by Egor Morozov.
- `f-c6bb9ac0c168` (info), deferred: branch-gone rerun names mode `local-merge` under `bolt_integration: pr`. Follow-up: report the configured mode. Approved by Egor Morozov.
- `f-191339cb4365` (info), deferred: `listIntentBolts` maps every readdir error to an empty list. Follow-up: refuse or warn on errors other than ENOENT. Approved by Egor Morozov.

### Pre-existing

None.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 268 files | CP-B Egor Morozov |
| 2 | amendment | conflict `c-3f9fea16cac8` (resolved `test-wrong`, procedural: redundant type assertion flagged by lint after `removal` became a declared option) | `integrations/specsmd/src/git/worktree/orca-provider-remove.test.ts` | Egor Morozov |

Existing test changed by the test author before the lock: `integrate-recovery.test.ts` (EC-7 of `integrate-work-branch`) now expects exit 0 "already integrated" instead of the former exit 3, per `orca-provider-live-smoke#EC-2`.

## Residual Risks

- The four deferred findings concern the rerun path of `aidlc-git integrate` after a completed integration and `listIntentBolts` error handling; none affects data, all are tracked in the findings ledger with follow-ups.
- Polling bound of the Orca removal: default 30 s (poll 250 ms); a removal slower than that is refused with exit 3 and the branch is kept, a rerun finishes the integration.
- The live test depends on a reachable Orca runtime and creates one real worktree; it is skipped unless `AIDLC_GIT_LIVE_ORCA=1`.

## Manual Criteria

- `orca-provider-live-smoke#AC-1`: checked by the live run quoted above (6 passed).
- `orca-provider-live-smoke#AC-2`: checked by the run without the variable (live test skipped) and by the `liveOrcaDecision` regression tests; both green.
- `orca-provider-live-smoke#AC-3`: checked by `orca-fixture.test.ts` (client parses the recorded reply; the fake reply has the recorded key structure); green.
- `orca-provider-live-smoke#EC-3`: regression guard `integrate-rerun.test.ts`, green.
- `inception-commit-paths#EC-2`: regression guard `commit-inception.test.ts`, green.

## CP-C Options

1 - **Approve**: record `aidlc-gate checkpoint --bolt orca-live-check-smoke-ba4ddd98 --name report --approved-by <human>`, then run
    `aidlc-gate complete-check --bolt orca-live-check-smoke-ba4ddd98` and `node .specsmd/aidlc/scripts/bolt-complete.cjs orca-live-check-smoke-ba4ddd98`
