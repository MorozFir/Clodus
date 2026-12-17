---
stage: report
bolt: bolt-execution-wiring-44ef99e2
created: 2026-10-29T03:00:00Z
---

# Verification Report - bolt-execution-wiring-44ef99e2

Source: `aidlc-gate report --bolt bolt-execution-wiring-44ef99e2` and `review-findings.md` (rendered from the ledger).
Review rule: developer decision 2026-10-28 (review once after the bolt end); every disposition below was approved by the coordinator.

## Rounds

| Round | Verifiers | Findings added | Decision |
|-------|-----------|----------------|----------|
| 1 | security, functional, edge-case | 16 | fix (coordinator exception: security high, ac-not-met, high edge-case) |
| 2 | security, functional, edge-case | 5 (3 resolved from round 1) | fix (minimal fix by coordinator decision) |
| 3 | security, functional, edge-case | 3 | settled at CP-C (coordinator decision A) |

## Gate Results

- Red gate: epoch 1 (35 tests), extensions at epochs 4, 5 (repro tests of the fix rounds), test-wrong amendments at epochs 2, 3, 6 (lint and path fixes in locked tests).
- Green gate: passed at tree f2e0e9eb81368af6515b956afebecc894dbddaf3 (build, typecheck, lint, tests, stability, coverage).

## Findings by Status

- Fixed (4): f-17a739ca29b0, f-4b910524a93b (session run on its own bolt branch), f-f67ef9843bd2 (removed worktree of an integrated bolt), f-ac284ea98ddf (script taken from the bolt worktree) - the last one only partly, see below.
- Deferred under one follow-up (coordinator decision A 2026-10-29): f-e76a97accaee, f-b3e28a7427d3, f-e86b10aa8711, f-37ab4b13a86e, f-2a457319418b, f-92c25d3edcb3. Follow-up: finish must not execute worker-controlled code; it requires the bolt record complete and never runs `bolt-complete.cjs`. Operational rule until then: the coordinator runs `bolt-complete.cjs` itself and commits the completion before `aidlc-run finish`; `finish` skips the script when `bolt.md` in the bolt worktree is complete.
- Deferred / accepted (low and medium, coordinator-approved): f-73cc62097fa7, f-9e3f5ee8b893, f-fd0c90407ed0, f-3525e85cfeae, f-36c84f023cb4, f-597880414246, f-7465aeea0ea4, f-268ad253bb4d, f-3221f77da662, f-7392304439b9, f-7f705d4025a8, f-912a58adb5b4 (deferred); f-364f17fbb2f5, f-880d1c77ea38 (accepted).

## Residual Risks

- Worker-built `aidlc-git` dist can still run through `bolt-complete.cjs` when `finish` completes the bolt (the `AIDLC_GIT_BIN` pin does not help: the launcher derives its root from the working directory). Mitigated by the operational rule above.
- `bolt-complete.cjs` integrates by itself; the first `finish` of an isolated in-progress bolt fails on the dirty topic worktree.
- Default limits follow the runner loader (`verifiers_per_bolt` 3, `min_free_memory_mb` 1024); the lock directory of the scheduler state is `.run-lock`; run entries carry no `client` field.
- Gate state: the loop ended in phase `extending-tests` after settlement (the settlement preceded `decide`); `complete-check` does not pass until the coordinator resolves it.

## Manual Criteria

None.

## CP-C Options

1 - **Approve**: record the report checkpoint, run `aidlc-gate complete-check` (requires phase `reporting`).
2 - **Fix now**: not available, the budget is spent.
3 - **Accept / Defer**: done for every finding.
