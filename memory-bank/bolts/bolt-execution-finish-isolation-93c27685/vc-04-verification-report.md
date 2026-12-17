---
stage: report
bolt: bolt-execution-finish-isolation-93c27685
created: 2026-11-03T09:00:00Z
---

# Verification Report - bolt-execution

## Summary

- **Bolt**: bolt-execution-finish-isolation-93c27685
- **Base commit**: d2e6da9df40c2a664d6c4f33ab5b587350cbd245
- **Reviewed tree**: 1ecd1b1c666fb0d092b5964929248d5280761b98
- **Review round**: 1 (fix passes used: 0 of 1)
- **Recommendation records**: CP-A (2026-11-02T14:22:55Z), CP-B (2026-11-02T15:04:54Z) and three conflicts resolved
  `test-wrong` (c-bfa13ca53dc1, c-d07c4104047a, c-8aad155a774f), all with reason `review after bolt end`
- **Last decision**: done (single-round)
- **Findings**: 10 OPEN, 0 FIXED, 0 REFUTED, 0 ACCEPTED (one of the 10, f-686300b1bb65, is pre-existing)

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 10 | 2 | done | single-round |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 3 | fail; property test classified `panic` | `verification/gates/red-0-1.json` |
| red | 0 | 2 | 0 | pass | `verification/gates/red-0-2.json` |
| green | 0 | 1 | 3 | fail; 4 vendored-patch drift tests (`aidlc-sync verify`) | `verification/gates/green-0-1.json` |
| green | 0 | 2 | 3 | fail | `verification/gates/green-0-2.json` |
| green | 0 | 3 | 0 | pass | `verification/gates/green-0-3.json` |

- Changed-line coverage: 0.8878
- Stability runs and mutation: as recorded in `green-0-3.json`

## Findings by Status

### OPEN

- f-30f613db3de4 (high, load-bearing, `ac-not-met`): the run brief tells workers to run `bolt-complete.cjs`, the worker
  profile (`profile.ts`, not owned by this bolt) has no rule for it.
- f-6fbe045e7198 (high, load-bearing, `ac-not-met`): `bolt-complete.cjs` run by the coordinator without `AIDLC_GIT_BIN`
  uses the launcher of the bolt worktree.
- f-979b2d133aee (medium, security, unverified): `finish` runs git queries in the bolt worktree, whose `.git` file the
  worker controls.
- f-db64c4c6ed12 (medium): a refused finish appends a run record; the retry appends a second one.
- f-5e580fa6f136, f-76da382be234, f-86f35473067a, f-cb5ab3b2d984, f-fe5ada6b7bbe (low): advisory.

### FIXED

None

### REFUTED

None

### ACCEPTED

None

### Pre-existing

- f-686300b1bb65 (medium): the completion check accepts a dirty bolt worktree that `integrate` then refuses.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 613 files | CP-B recommendation |
| 2 | amendment | c-bfa13ca53dc1 | integration-fixes.test.ts | recommendation |
| 3 | amendment | c-d07c4104047a | integration-fixes.test.ts | recommendation |
| 4 | amendment | c-8aad155a774f | findings-r2.test.ts | recommendation |

## Residual Risks

- The worker allow-list entry `finish <bolt>` and the `bolt-complete.cjs` rule are in `profile.ts` (bolt of
  `human-interface-guards`); until then the tool-level refusal in `finishRun` is the enforcement point.
- Docs and skills describing the order are in the docs-sync bolt.
- Repository-local git configuration of the bolt worktree applies to the git queries of `finish` (f-979b2d133aee).

## Manual Criteria

- `finish-refused-for-worker#AC-2`: handed over to `human-interface-guards` (`profile.ts`); pending.
- `worker-completes-record-order#AC-2`: handed over to the docs-sync bolt; pending.

## CP-C Options

1 - **Approve**: `aidlc-gate checkpoint --bolt bolt-execution-finish-isolation-93c27685 --name report --approved-by <human>`, then
    `aidlc-gate complete-check` and `node .specsmd/aidlc/scripts/bolt-complete.cjs <bolt-id>`
2 - **Fix pass**: for f-30f613db3de4, f-6fbe045e7198
3 - **Accept**
4 - **Defer**
