---
stage: report
bolt: lock-test-names-skip-markers
created: 2026-10-11T19:00:00Z
---

# Verification Report - lock-test-names

Written from `aidlc-gate report --bolt lock-test-names-skip-markers --json`. The detailed finding list is in
`review-findings.md`, rendered by the gate.

## Summary

- **Bolt**: lock-test-names-skip-markers
- **Base commit**: a37d0573efd39a00061777655ab352afd1ed79a4
- **Reviewed tree**: 755740ba4b93a89c879ac572f64171a1a198f79b (green-1-2)
- **Rounds**: 2 (extra rounds granted: 1)
- **Last decision**: done (clean)
- **Findings**: 0 OPEN, 3 FIXED, 1 REFUTED, 12 ACCEPTED (16 total: 6 medium, 9 low, 1 info)

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 10 | 0 | done | clean (extra round granted to fix confirmed findings) |
| 2 | ok | ok | ok | 6 | 0 | escalate, then done | decision-needed (f-ada403c4b7b2), then clean |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 0 | pass; 13 of 13 planned tests `assertion` | `verification/gates/red-0-1.json` |
| green | 0 | 1 | 3 | fail; coverage step (load-induced failures in the coverage run) | `verification/gates/green-0-1.json` |
| green | 0 | 2 | 3 | fail; test step, 6 timing-sensitive tests under load | `verification/gates/green-0-2.json` |
| green | 0 | 3 | 0 | pass | `verification/gates/green-0-3.json` |
| red | 1 | 1 | 0 | pass (findings); not reproduced: f-2e79b9c58157, f-30af7c3ef78d | `verification/gates/red-1-1.json` |
| green | 1 | 1 | 3 | fail; coverage step (load-induced) | `verification/gates/green-1-1.json` |
| green | 1 | 2 | 0 | pass | `verification/gates/green-1-2.json` |

- Changed-line coverage: 0.9115 (threshold 0.8)
- Stability runs: 3, 69 tests, flaky tests: none, unreported: 0
- Mutation (advisory): not configured

## Findings by Status

### OPEN

None.

### FIXED

- f-9e40de56ce73 (medium) - conditional skip with a blank or comment before `(` not counted; repro tests in
  `lock-skip-markers-fixes.test.ts`; fixed in round 1 fix.
- f-b5fef4ae318d (low) - same group as f-9e40de56ce73; fixed in round 1 fix.
- f-89dbcccab566 (medium) - all-conditional unlisted file switched a scan lock to runner; repro test in
  `lock-skip-markers-fixes.test.ts`; fixed in round 1 fix.

### REFUTED

- f-4202eb086bc6 - all-conditional files locked with no names; refuted as not required by the story (AC-3 requires
  `tests: []`).

### ACCEPTED

All approved by Egor Morozov (delegated full-automation policy, recommended option).

- f-ada403c4b7b2 (low, accepted): compact skip count can raise counts of files locked by a running bolt; fail-closed,
  recoverable through an amendment conflict.
- f-71678f89efe6 (info, accepted): project skip patterns with blanks do not match after the compact count.
- f-d608fb54c989 (low, accepted): fixed in round 1 fix (`isRegex`, `isAllConditional`).
- f-425d5c2abd52 (low, accepted): notes corrected in round 1 fix.
- f-99926fafba8c (low, accepted): notes corrected in the report stage.
- f-2e79b9c58157 (low, accepted): not reproduced; division test added.
- f-30af7c3ef78d (low, accepted): not reproduced; mixed-file test added.
- f-58b495357c21 (medium, deferred): JSX `</` lexed as a regex start; no `.tsx`/`.jsx` test file exists. Follow-up:
  JSX-aware lexing for `.tsx`/`.jsx`.
- f-1cf8b0bc692b (medium, deferred): all-conditional file with unresolved titles is refused (fail-closed). Follow-up:
  count unresolved conditional calls in the all-conditional rule.
- f-b2f61e539d53 (medium, deferred): moving a skip marker between tests keeps the count. Follow-up: per-test skip
  markers in the lock.
- f-a5240ebf8a6a (low, deferred): division after postfix `++`/`--` taken for a regex. Follow-up in `startsRegex`.
- f-20bcab5ff5fa (low, deferred): `inClass` naming. Follow-up rename.

### Pre-existing

- f-89dbcccab566 was voted `predates` by the refuter; it was fixed in this bolt regardless.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 189 files (111 runner, 78 scan) | CP-B Egor Morozov |
| 2 | amendment | c-148602de1766 (test-wrong) | `src/gate/tests/config.test.ts` | Egor Morozov |
| 3 | extension | f-2e79b9c58157, f-30af7c3ef78d, f-89dbcccab566, f-9e40de56ce73, f-b5fef4ae318d | `lock-skip-markers-fixes.test.ts`, `test-scan-division.test.ts` | gate |

## Residual Risks

- Count-based skip markers do not detect a marker moved from one test to another (f-b2f61e539d53, deferred).
- The regex heuristic misreads JSX closing tags and division after postfix operators (f-58b495357c21,
  f-a5240ebf8a6a, deferred); only names from the static scan are affected, runner-listed names are not.
- Bolts already running may see higher skip counts on files with spaced skip forms (f-ada403c4b7b2, accepted,
  fail-closed).

## Manual Criteria

- `conditional-skip-lock-markers#AC-5`: checked at CP-C by review of the diff of
  `src/gate/loop/lock-command-warnings.test.ts`: the `warning: ` lines are compared with
  `warnings.map((message) => "warning: " + message)` by `toEqual` (order and text), replacing the length check. Result:
  met.

## Delegated Decisions

- CP-A, CP-B, CP-C: approved by Egor Morozov (delegated policy, recommended options).
- Conflict c-148602de1766 resolved `test-wrong` (consequence of AC-1).
- Extra round 1 granted to fix confirmed medium/low findings (prefer fixing over deferring).
- Round 2 dispositions listed under ACCEPTED.
- Coordinator decisions (Egor Morozov): run green only on an idle machine; serialise red/green with the shared lock
  `/tmp/claude-1000/gate-test-scan-each.lock`.

## CP-C Options

1 - **Approve**: record `aidlc-gate checkpoint --bolt lock-test-names-skip-markers --name report --approved-by <human>`,
    then run `aidlc-gate complete-check --bolt lock-test-names-skip-markers` and
    `node .specsmd/aidlc/scripts/bolt-complete.cjs lock-test-names-skip-markers`
2 - **Fix now**: not available (extra rounds exhausted)

CP-C: approved by Egor Morozov (delegated policy, option 1).
