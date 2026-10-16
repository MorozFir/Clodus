---
stage: report
bolt: model-config-local-precommit
created: 2026-10-14T16:40:00Z
---

# Verification Report - model-config

Written from `aidlc-gate report --bolt model-config-local-precommit --json`. The detailed finding list is in
`review-findings.md`, rendered by the gate.

## Summary

- **Bolt**: model-config-local-precommit
- **Base commit**: 7dd2c00894f15ae00c21b74cc02d530e57459f74
- **Reviewed tree**: a738efb616397ee9edbf094310ea851b16612984
- **Rounds**: 1 (extra rounds granted: 0)
- **Last decision**: done (clean)
- **Findings**: 0 OPEN, 0 FIXED, 2 REFUTED, 3 ACCEPTED

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 5 | 0 | done | clean |

Functional `ac_verdicts`: `local-settings-pre-commit#AC-1`..`#AC-5` all `compliant`.

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 0 | pass; 22 tests: 15 `assertion`, 7 `not-implemented` | `verification/gates/red-0-1.json` |
| green | 0 | 1 | 0 | pass; tamper, build, typecheck, lint, test, stability, coverage pass; mutation skipped | `verification/gates/green-0-1.json` |

- Changed-line coverage: 1 (threshold 0.8)
- Stability runs: 3 (22 tests), flaky tests: none
- Mutation (advisory): not run (no tool configured)

## Findings by Status

### OPEN

None.

### FIXED

None.

### REFUTED

- `f-06ac2a204182` (low): printed `git restore --staged <path>` is not usable on an unborn branch or from a
  subdirectory - refuted by the gate tally (verdict `not-required-by-spec`).
- `f-ffa5745b227c` (low): commits made by revert, cherry-pick, rebase or merge bypass the pre-commit rule - refuted by
  the gate tally (verdict `not-required-by-spec`).

### ACCEPTED

- `f-67fc12ecd924` (low, accepted): core.ignorecase lookup failure silently disables case-folded matching. Rationale:
  an invalid `core.ignorecase` value makes git fail on configuration parsing (`fatal: bad boolean config value`, exit
  128), so `git diff --cached` fails first and the hook refuses; an unset key is treated as case-sensitive by git
  itself. Approved by Egor Morozov (delegated, by recommendation).
- `f-fdb48c8b2d18` (low, accepted): boolean `ignoreCase` lacks the is/has/can prefix. Rationale: the name mirrors
  `core.ignorecase` and the interface approved at CP-A. Approved by Egor Morozov (delegated, by recommendation).
- `f-98c28509c2b6` (low, accepted): thrown diff failures are reported under the protected-branch rule. Rationale: the
  commit is still refused (fail-closed); only the label differs. Approved by Egor Morozov (delegated, by
  recommendation).

### Pre-existing

None.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 357 files | CP-B Egor Morozov |

## Carried Findings

The 16 findings deferred by `model-config-schema` are staging routes of the personal settings file; each one ends in
a commit whose index holds the file, which the `local-settings` pre-commit rule now refuses (AC-1, AC-2, verified by the
locked tests through the hook on real repositories, including linked work trees, `GIT_INDEX_FILE` and case variants).
Three of them describe precision defects of the shell-command guard rather than staging routes (`f-2c2b0079345f`,
`f-2d336731466d`, `f-cf51e1086421`); they concern `local-settings-rule.ts`, outside the owned path, and keep their
accepted status from `model-config-schema`.

## Residual Risks

- `git commit --no-verify` and repositories without the installed hooks skip every pre-commit rule; `.gitignore` and the
  shell-command guard remain the other layers.
- Commits created without the pre-commit hook (`git merge` without conflicts, `cherry-pick`, `rebase`) are outside the
  rule (f-ffa5745b227c, refuted as not required by the story).
- The three accepted low findings above.

## Manual Criteria

None.

## CP-C Options

1 - **Approve**: record `aidlc-gate checkpoint --bolt model-config-local-precommit --name report --approved-by <human>`,
    then run `aidlc-gate complete-check --bolt model-config-local-precommit` and
    `node .specsmd/aidlc/scripts/bolt-complete.cjs model-config-local-precommit`
2 - **Fix now**: no medium or not-reproduced findings are listed, so no extra round is proposed
3 - **Accept**: done for the three low findings
4 - **Defer**: not used
