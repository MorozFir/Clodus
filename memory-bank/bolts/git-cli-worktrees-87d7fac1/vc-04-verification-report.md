---
stage: report
bolt: git-cli-worktrees-87d7fac1
created: 2026-10-10T20:05:00Z
---

# Verification Report - git-cli

## Summary

- **Bolt**: git-cli-worktrees-87d7fac1
- **Base commit**: 4c8d58bdce818593fabc9b20047281b5d1e3e4b1
- **Reviewed tree**: 9c4d735b99a7428181ef3d1eb2447ac148a042d0 (green-2-1, exit 0)
- **Rounds**: 3 (extra rounds granted: 1)
- **Last decision**: done (clean)
- **Findings**: 0 OPEN, 11 FIXED, 2 REFUTED, 22 ACCEPTED (2 of them deferred at CP-C) (35 total; 14 medium, 21 low, 0 high or critical)

## Rounds

| Round | Security | Functional | Edge-case | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|----------|---------|
| 1 | ok | ok | ok | 1 | fix | open-load-bearing (after escalation decision-needed, resolved by Egor Morozov) |
| 2 | ok | ok | ok | 1 | escalate | no-progress (extra round granted by Egor Morozov) |
| 3 | ok | ok | ok | 0 | done | clean (after escalation decision-needed, resolved by Egor Morozov) |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 0 | pass; 189 tests, 124 not-implemented, 65 assertion | `verification/gates/red-0-1.json` |
| green | 0 | 1 | 3 | fail; hook-spawn latency test under host load | `verification/gates/green-0-1.json` |
| green | 0 | 2 | 0 | pass; changed lines 0.9225 | `verification/gates/green-0-2.json` |
| red | 1 | 1-3 | 3, 0, 0 | attempt 1: three symlink tests classified panic (`rejects` on a resolved promise), rewritten; attempts 2-3 pass | `verification/gates/red-1-*.json` |
| green | 1 | 1 | 0 | pass; changed lines 0.9274 | `verification/gates/green-1-1.json` |
| green | 1 | 2 | 3 | fail; timing tests (hook-spawn, launchers) at load average 36-51 | `verification/gates/green-1-2.json` |
| green | 1 | 3 | 6 | escalated; timing tests and four e2e scenarios at load average rising to 30; resumed by Egor Morozov | `verification/gates/green-1-3.json` |
| red | 2 | 1 | 0 | pass (findings mode) | `verification/gates/red-2-1.json` |
| green | 2 | 1 | 0 | pass; changed lines 0.9335 | `verification/gates/green-2-1.json` |

- Changed-line coverage of the last green: 0.9335 (threshold 0.8); the earlier greens reported 0.9225 and 0.9274.
- Stability runs: 3, flaky tests: none recorded.
- Mutation (advisory): not run.
- Failing greens were caused by timing tests under host load (other bolts running); the passing greens ran at load below 8 at start.

## Findings by Status

The complete list with locations is in `review-findings.md`.

### OPEN

None at CP-C. The two lows below were deferred by Egor Morozov at CP-C (follow-up: story status-worktree-sources in bolt git-cli-commits-87d7fac1, which also tracks `f-1a6ecc0d7103`).

- (deferred) `f-726d6702ab5f` (low): status reports a missing or unreadable target as `unmerged` without a warning. Not fixed: no load-bearing finding remained, so the loop returned `done` and granted no further round.
- (deferred) `f-a00e13665805` (low): the worktree of a started bolt is reported only when `git.branch` of `bolt.md` at the topic tip matches. Not fixed, same reason.

### FIXED

Round 1 and 2 fixes with repro tests (lock epochs 2 and 3): `f-3fe6c9569dce` (fallback logged at warn), `f-c0f5c3a549bf` (symlinked log), `f-f46a82dc8661` (bolt.md read from the topic tip), `f-3b09016aee5d` (integrated bolt restart), `f-27fae6b0f7e0` (Orca failure outcomes), `f-2901ef4e8902` (malformed requires_bolts), `f-0acd2b19546d` and `f-4881eb54dfab` (per-entry provider keys), `f-bd6fd24f2ead` and `f-c1b2ecf5bf77` (merge-parent integrated state), `f-41d350813a9d` (unparsable recorded bolt.md gives incomplete).

### REFUTED

`f-732b2b877811` (property test for AC-6 not required by the spec), `f-a8c558524eba` (not required by the spec).

### ACCEPTED

20 findings. Decisions recorded by Egor Morozov:

- Decisions fixed in round 1: `f-1e46c1866d1e`, `f-f48f9f3a0f70` (integrated means merged into the integration target), `f-b2472ff5dc8f` (detached HEAD refused whenever `git.base_commit` is used); accepted as implemented: `f-c2d620248104` (exit 2 for an invalid argument-derived name).
- Deferred: `f-d17382744bf2` (worktree_root validation, to git-cli-delivery-87d7fac1), `f-a915ab1b76ba` (state write rollback, to git-cli-commits-87d7fac1), `f-48679257e9a9` (status tolerance of one malformed bolt.md, to git-cli-commits-87d7fac1).
- Accepted: `f-48c1de48594b`, `f-9d49852f03e0`, `f-5e24ca64fde9`, `f-d693617bee4e`, `f-6de090425dba`, `f-be8194e0c0a4` (a branch with no own commits whose start commit is merged elsewhere can read integrated; exact fix needs a recorded creation commit), `f-c4b360cda1e8`, `f-df7da54c5379`, `f-2ee1a8f3788c` (symlink anchor limits), `f-46b5c4ed9abb`, `f-15dd1931bfac`, `f-6429ce53ca49` (notes wording).
- `f-1a6ecc0d7103` (medium): recorded as accepted with the decision "fix: status also reads git blocks from the worktrees and work-branch tips of the intent". The fix was not executed: the loop decided `done` after the acceptance and the single extra round was used. It is a residual risk below.

### Pre-existing

None.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 197 files | CP-B Egor Morozov |
| 2 | extension | f-0acd2b19546d, f-27fae6b0f7e0, f-2901ef4e8902, f-3b09016aee5d, f-3fe6c9569dce, f-c0f5c3a549bf, f-f46a82dc8661 | 4 files | gate |
| 3 | extension | f-0acd2b19546d, f-2ee1a8f3788c, f-41d350813a9d, f-46b5c4ed9abb, f-4881eb54dfab, f-bd6fd24f2ead, f-c1b2ecf5bf77, f-c4b360cda1e8 | 6 files | gate |
| 4 | amendment | c-328ddef84c2c (test-wrong) | start-findings.test.ts | Egor Morozov |
| 5 | amendment | c-99afb0d7c393 (test-wrong) | start-findings.test.ts | Egor Morozov |

The stub files were copied by the orchestrator because `stub_files` was empty in the init snapshot (CP-B procedural note).

## Residual Risks

- `f-1a6ecc0d7103`: `aidlc-git status` reads `git:` blocks of the current work tree only. Started bolts, stage branches and their worktrees recorded in other worktrees (uncommitted, written by the start commands) are not listed when status runs from the topic worktree. Proposed tracking: follow-up in git-cli-commits-87d7fac1.
- `f-726d6702ab5f`, `f-a00e13665805`: the open lows above.
- The argv and the JSON shape of `orca worktree create --json` are assumed in unit tests with a fake runner; a smoke run against the real Orca runtime is not done.
- The integrated state of a branch without own commits (`f-be8194e0c0a4`) can be wrong in a narrow case.
- The timing-sensitive tests fail under heavy host load; the gate results above were obtained at low load.

## Manual Criteria

None.

## CP-C Options

1 - **Approve**: record the checkpoint, run `aidlc-gate complete-check` and `bolt-complete.cjs`
2 - **Fix now**: no extra round remains (`max_extra_rounds` 1 used)
3 - **Accept**: for the two open findings
4 - **Defer**: for the two open findings (follow-up git-cli-commits-87d7fac1)
