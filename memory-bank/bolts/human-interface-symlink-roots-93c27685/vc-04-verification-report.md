---
stage: report
bolt: human-interface-symlink-roots-93c27685
created: 2026-11-05T14:30:00Z
---

# Verification Report - human-interface

## Summary

- **Bolt**: human-interface-symlink-roots-93c27685
- **Base commit**: 8c8ad9ccc871d2b324b6a2d0a2bc7a92e21fcfb4
- **Reviewed tree**: ef6854aca691125c2c950f9d6ae042d1875f2e41
- **Review round**: 1 (fix passes used: 0 of 1)
- **Recommendation records**: CP-A (2026-11-05T10:35:18Z), CP-B (2026-11-05T10:53:47Z), procedural conflict `c-86189f792dc6` resolved test-wrong (2026-11-05T11:08:41Z), all with reason `review after bolt end`
- **Last decision**: done (single-round)
- **Findings**: 2 OPEN, 0 FIXED, 0 REFUTED, 0 ACCEPTED

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 2 | 0 | done | single-round |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 3 | fail; 6 tests of class `panic` (property tests and `rejects` assertions without `AssertionError` text) | `verification/gates/red-0-1.json` |
| red | 0 | 2 | 0 | pass | `verification/gates/red-0-2.json` |
| green | 0 | 1 | 3 | fail; 5 tests of `topic-worktree.test.ts` (conflict `c-86189f792dc6`) | `verification/gates/green-0-1.json` |
| green | 0 | 2 | 0 | pass | `verification/gates/green-0-2.json` |

- Changed-line coverage: 1
- Stability runs and mutation: as reported in `green-0-2.json`; no flaky tests reported by the gate

## Findings by Status

### OPEN

- `f-f7922d5a3b3a` (low, functional): implementation notes said no conflict was raised although AC-1 broke a locked test. The notes were corrected in `vc-03-implementation-notes.md` after the round; the finding stays OPEN until settled at CP-C.
- `f-cde1f42b8306` (medium, edge-case, pre-existing): a lexical `git.topic_worktree` inside the bolt worktree is trusted when its symlink points outside (`trusted-root.ts:359`, `topicLevel`).

### FIXED

None

### REFUTED

None

### ACCEPTED

None

### Pre-existing

- `f-cde1f42b8306` (medium): advisory; the reverse direction of AC-1 (lexical inside, real path outside), not covered by the stories of this bolt.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 644 files | CP-B recommendation |
| 2 | amendment | `c-86189f792dc6` | `integrations/specsmd/src/run/questions/topic-worktree.test.ts` | coordinator (procedural, review after bolt end) |

## Residual Risks

- `f-cde1f42b8306`: a topic worktree whose lexical path lies inside the bolt worktree but whose real path is outside is still trusted. The real-path destination is outside the worker-writable tree, so it is tracked as a follow-up.
- The security verifier left one open question about an older matter: whether workers are blocked from writing `verification/state.json`, from which `topicLevel` reads `base_commit`.
- A topic worktree that contains the bolt worktree is not refused (not covered by the stories).

## Manual Criteria

None

## CP-C Options

1 - **Approve**: record `aidlc-gate checkpoint --bolt human-interface-symlink-roots-93c27685 --name report --approved-by <human>`, then run `aidlc-gate complete-check` and `bolt-complete.cjs`
2 - **Fix pass**: not applicable; no confirmed `high`/`critical` security finding and no load-bearing `ac-not-met` finding
3 - **Accept**: `f-f7922d5a3b3a` (notes corrected)
4 - **Defer**: `f-cde1f42b8306` with a follow-up
