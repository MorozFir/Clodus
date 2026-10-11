---
stage: report
bolt: git-cli-foundation-87d7fac1
created: 2026-10-10T14:26:47Z
---

# Verification Report - git-cli

Written from `aidlc-gate report --bolt git-cli-foundation-87d7fac1 --json`. The detailed finding list is in `review-findings.md`.

## Summary

- **Bolt**: git-cli-foundation-87d7fac1
- **Base commit**: 754a93d3e513ca824e703d95c9b2838b59891d7f
- **Reviewed tree**: 01327acc9a2a759a7610fa12e3cb3f89165a216c (green round 1, attempt 1)
- **Rounds**: 2 (extra rounds granted: 1)
- **Last decision**: done (clean)
- **Findings**: 0 OPEN, 8 FIXED, 3 REFUTED, 19 ACCEPTED (7 accepted, 12 deferred) after CP-C

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 21 (1 high, 6 medium, 14 low) | 2 | escalate | decision-needed |
| 2 | ok | ok | ok | 9 new (1 medium, 8 low; advisory from round 2) | 0 | done | clean (after 3 deferrals) |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 0 | pass; 164 planned tests | `verification/gates/red-0-1.json` (lock rejected at CP-B) |
| red | 0 | 2 | 0 | pass; 170 planned tests, 110 `not-implemented`, 60 `assertion` | `verification/gates/red-0-2.json` |
| green | 0 | 1 | 0 | pass | `verification/gates/green-0-1.json` |
| red | 1 | 1 (`--findings`) | 0 | pass; 17 repro tests `assertion`; f-bc2704a9d5da not reproduced | `verification/gates/red-1-1.json` |
| green | 1 | 1 | 0 | pass | `verification/gates/green-1-1.json` |

- Changed-line coverage: 0.9312 (threshold 0.8); changed-branch coverage: 0.8722 (threshold 0.75)
- Stability runs: 3, flaky tests: none
- Mutation (off): not configured
- Gates ran with the gate built from `feature/git-workflow` (after merging `fix/gate-checkpoint-reject`) and
  `AIDLC_GATE_COMMAND_TIMEOUT_MS=600000`; `vitest.config.ts` cherry-picked from that fix.

## Findings by Status

### OPEN (at the start of CP-C)

- f-bc2704a9d5da (medium, not-reproduced): property test for any length; added as a regression test at epoch 2.
- f-245c4c9264ae (low): implementation notes misstated the ordinal rule; notes corrected.
- f-304f9bdadc48 (low, advisory): implementation notes misstated the `#` body lines; notes corrected.
- f-317b69814cc9 (low, confirmed): `buildBranchName` accepts a bolt id of another intent.
- f-3738189c14af, f-a288b28cc461, f-e3ab839a971a (low, advisory): precision of the hashed bolt branch match.
- f-92f282e81176 (low, confirmed): the ref-name pattern accepts names git rejects.
- f-21447edfd989, f-ca1ab151fcf2 (low): `id check` output with `--no-fetch` and with an empty fetch error.
- f-be76f508fd46, f-dfbb214484aa (low, advisory): scissors line handling (comment character, `-m` messages).
- f-563890b0aed0, f-66f67a7e840e, f-a429cb554a27 (low): strength of three locked tests.

### FIXED

f-11b38adc5351, f-13c0dd630326, f-1bcc1dd15262, f-dd06abcb5e17, f-9d8ef442eba3, f-e09e4bf29a0d, f-c9c0c0127be3,
f-df0cdd7c1f13 (repro tests at epoch 2, fixed in round 1).

### REFUTED

f-33f6f57c2b4c, f-9048adf5a360, f-ff0c63e2be83 (not required by the stories).

### ACCEPTED

- f-da912d337754 (low), accepted: launcher root resolution is the same as the other launchers.
- f-82c8661c94c4, f-aa5af5a4e6de, f-1323d4ae8aa9, deferred to story `commit-message-cleanup-modes` of bolt
  `git-guards-bash-rules-87d7fac1`.

Recorded at CP-C, approved by Egor Morozov:

- Accepted: f-bc2704a9d5da (regression property test at epoch 2), f-245c4c9264ae and f-304f9bdadc48 (notes
  corrected), f-563890b0aed0, f-66f67a7e840e, f-a429cb554a27 (behavior correct, tests less strict than possible).
- Deferred to bolt `git-cli-worktrees-87d7fac1`: f-317b69814cc9, f-3738189c14af, f-a288b28cc461, f-e3ab839a971a
  (match through recorded `git:` blocks), f-92f282e81176 (`git check-ref-format`), f-21447edfd989, f-ca1ab151fcf2
  (fetch warning format).
- Deferred to story `commit-message-cleanup-modes`: f-be76f508fd46, f-dfbb214484aa.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial (after a CP-B reject of the first lock) | - | 176 files | CP-B Egor Morozov |
| 2 | extension | f-11b38adc5351, f-13c0dd630326, f-1bcc1dd15262, f-dd06abcb5e17, f-9d8ef442eba3, f-bc2704a9d5da, f-e09e4bf29a0d, f-c9c0c0127be3, f-df0cdd7c1f13 | 5 `*-findings.test.ts` files | gate |

## Residual Risks

- Commit message validation does not yet know the git cleanup mode; covered by story `commit-message-cleanup-modes`.
- Branch matching of hashed bolt ids works on names; recorded `git:` state (bolt `git-cli-worktrees-87d7fac1`) will make
  it exact.

## Manual Criteria

None.

## CP-C Options

1 - **Approve**: `aidlc-gate checkpoint --bolt git-cli-foundation-87d7fac1 --name report --approved-by <human>`, then
    `aidlc-gate complete-check --bolt git-cli-foundation-87d7fac1` and `node .specsmd/aidlc/scripts/bolt-complete.cjs git-cli-foundation-87d7fac1`
2 - **Fix now**: not available (max_extra_rounds 1, used 1)
3 - **Accept**: `aidlc-gate finding accept --bolt git-cli-foundation-87d7fac1 --finding <f-id> --kind accepted --rationale <text> --approved-by <human>`
4 - **Defer**: `aidlc-gate finding accept --bolt git-cli-foundation-87d7fac1 --finding <f-id> --kind deferred --follow-up <text> --rationale <text> --approved-by <human>`
