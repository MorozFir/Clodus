---
stage: report
bolt: upstream-relock-lock-kind
created: 2026-10-11T23:58:00Z
---

# Verification Report - upstream-relock

Written from `aidlc-gate report --bolt upstream-relock-lock-kind --json`. The detailed finding list is in
`review-findings.md`, rendered by the gate.

## Summary

- **Bolt**: upstream-relock-lock-kind
- **Base commit**: f4771246879e204a3e0a9b6a967445465e4d2c17
- **Reviewed tree**: 9b67c4cbda138ffcef0f733842db3514cad81e6b (green-3-1)
- **Rounds**: 4 (extra rounds granted: 1)
- **Last decision**: done (clean)
- **Findings**: 0 OPEN, 9 FIXED, 4 REFUTED, 12 ACCEPTED (25 total: high 1, medium 14, low 10)

## Rounds

| Round | Security | Functional | Edge-case | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|----------|---------|
| 1 | ok | ok | ok | 1 | fix | open-load-bearing, repro-required |
| 2 | ok | ok | ok | 1 | fix | open-load-bearing (after decision-needed escalation; f-56876a0d3753 deferred) |
| 3 | ok | ok | ok | 1 | escalate | budget (after decision-needed escalation; f-ae9b3272607e deferred; extra round granted) |
| 4 | ok | ok | ok | 0 | done | clean (after decision-needed escalation; dispositions below) |

## Gate Results

As listed by `aidlc-gate report` (report files of round 0 were reused after the resume of the attempt budget):

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 0 | pass; 32 planned tests, 18 assertion, 14 not-implemented | `verification/gates/red-0-1.json` |
| green | 0 | 1 | 3 | fail; stability: flaky property test (substring oracle, conflict c-dc92de1ba293) | `verification/gates/green-0-1.json` |
| green | 0 | 2 | 0 | pass; changed-line coverage 0.9422 | `verification/gates/green-0-2.json` |
| green | 0 | 3 | 3 | fail; 3 long-running tests timed out under load (pass in isolation) | `verification/gates/green-0-3.json` |
| red | 1 | 1 | 0 | pass (findings) | `verification/gates/red-1-1.json` |
| green | 1 | 1 | 0 | pass; changed-line coverage 0.9348 | `verification/gates/green-1-1.json` |
| red | 2 | 1 | 3 | fail; repro test class panic (uncaught LockRefusedError) | `verification/gates/red-2-1.json` |
| red | 2 | 2 | 0 | pass (findings) | `verification/gates/red-2-2.json` |
| green | 2 | 1 | 0 | pass; changed-line coverage 0.9352 | `verification/gates/green-2-1.json` |
| red | 3 | 1 | 0 | pass (findings) | `verification/gates/red-3-1.json` |
| green | 3 | 1 | 0 | pass; changed-line coverage 0.9307 | `verification/gates/green-3-1.json` |

Earlier green attempts of round 0 that the reused report files no longer show: a failure on `githooks/*` file modes
(worktree umask, fixed with `chmod 755`, no tracked change) and a coverage-run failure under load (see `vc-01-plan.md`).

- Changed-line coverage: 0.9307 (threshold 0.8); changed-branch coverage: 0.8938 (threshold 0.75) (green-3-1)
- Stability runs: 3, flaky tests: none (green-3-1)
- Mutation (advisory): not run (no command configured)

## Findings by Status

### OPEN

None.

### FIXED

- f-9b4874ce9c46 (high): removal of any locked test absent from the ref accepted; repro tests in
  `lock-upstream-round1.test.ts`, `lock-upstream-command-round1.test.ts`; fixed in round 2.
- f-ca961a998f04 (medium): ref resolved by git DWIM lets a tag shadow the base branch; `lock-upstream-command-round1.test.ts`;
  round 2.
- f-f91503f6b390 (low): git read failure taken as an absent file; `lock-upstream-round1.test.ts`; round 2.
- f-ad8b5b29f9e2, f-9652a394f548 (medium): second merge cannot remove a file an earlier upstream epoch brought;
  `lock-upstream-round2.test.ts`; round 3.
- f-81735e3a3763 (medium), f-e261cf5719e2 (low): ambiguity check disabled by `core.warnAmbiguousRefs=false`;
  `lock-upstream-command-round2.test.ts`; round 3.
- f-64ebc224d3b4 (low): git read failures thrown as plain Error; `lock-upstream-round2.test.ts`; round 3.
- f-60f1db440d1f (medium): removal of a file taken in before epoch 1 refused; `lock-upstream-round3.test.ts`; round 4.

### REFUTED

- f-08e38fb1a993, f-54b919639d44 (round 1): not required by spec (duplicates of f-9b4874ce9c46, which was confirmed).
- f-cda06b267291 (round 2): hand-merged modified file accepted on the additive check is the specified rule (AC-2).
- f-e219f26e6e71 (round 4): not required by spec.

### ACCEPTED

All approved by Egor Morozov under the delegated full-automation policy.

- f-56876a0d3753 (medium, deferred): no ancestry check of the ref. Follow-up: require the upstream commit to be an
  ancestor of HEAD and move the upstream fixtures to real merges.
- f-ae9b3272607e (medium, deferred): a ref containing the bolt's own commits. Follow-up: with f-56876a0d3753, refuse refs
  that contain first-parent commits of the bolt branch after base_commit.
- f-a59011846bc5, f-dc3d9e45f0e9, f-b7a4f18dfea2 (medium, deferred): the human-only guard misses spellings through shell
  expansion (`$'lock'`, braces) and launchers (`env`, `npx`, `sudo`); the gap is shared by every human-only gate command
  and the hook is best effort by design. Follow-up: general guard hardening of role-run `aidlc-gate` invocations.
- f-306bd61451fd (low, deferred): history-based removal accepts a bolt file recreated at a path the base branch once had.
  Follow-up: combine with the ref-ancestry follow-up.
- f-f14d09fc637a (low, deferred): paths passed to git as glob pathspecs. Follow-up: use `:(literal)<path>`.
- f-9363ce4aaf73 (low, accepted): plain role-run `lock` with `upstream`, `$` or a backtick is denied; roles do not run
  `lock`.
- f-66b3d0d4bdba (low, accepted): misleading "not locked" message on an access failure of `test-lock.json` alone.
- f-aad1cff49883 (low, accepted): weak output match in a locked no-lock test; exit code and unchanged state are asserted.
- f-23e42f4d7bea, f-cabf45b66395 (low, accepted; not reproduced): the test gaps were closed in round 2.

### Pre-existing

f-b7a4f18dfea2 describes behaviour of the guard that predates the bolt (launchers); it is listed under ACCEPTED.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 311 files | CP-B Egor Morozov |
| 2 | amendment | c-bbaa74d1dba8 | `lock-upstream.test.ts` | Egor Morozov |
| 3 | amendment | c-dc92de1ba293 | `lock-upstream.test.ts` | Egor Morozov |
| 4 | extension | f-23e42f4d7bea, f-9b4874ce9c46, f-ca961a998f04, f-cabf45b66395, f-f91503f6b390 | `lock-upstream-round1.test.ts`, `lock-upstream-command-round1.test.ts` | gate |
| 5 | extension | f-64ebc224d3b4, f-81735e3a3763, f-9652a394f548, f-ad8b5b29f9e2, f-e261cf5719e2 | `lock-upstream-round2.test.ts`, `lock-upstream-command-round2.test.ts` | gate |
| 6 | extension | f-60f1db440d1f, f-a59011846bc5 | `lock-upstream-round3.test.ts`, `bash-rules-upstream-round3.test.ts` | gate |

Final lock: epoch 6, 317 files.

## Residual Risks

- The human-only guard of `lock --upstream` is bypassable by a role run that spells the command through shell expansion
  or a launcher; the same holds for the other human-only gate commands. Tracked by the guard-hardening follow-up.
- `lock --upstream` does not verify that the ref is merged into HEAD or free of the bolt's own commits; the approval is
  recorded with `ref`, `commit` and `approved_by`. Tracked by the ref-ancestry follow-up.
- `state.updated` is not refreshed by the upstream epoch (accepted deviation, see `vc-01-plan.md`).

## Manual Criteria

None.

## CP-C Options

1 - **Approve**: record `aidlc-gate checkpoint --bolt upstream-relock-lock-kind --name report --approved-by <human>`, then
    run `aidlc-gate complete-check --bolt upstream-relock-lock-kind` and
    `node .specsmd/aidlc/scripts/bolt-complete.cjs upstream-relock-lock-kind`
2 - **Fix now**: no extra round left (1 of 1 used)
3 - **Accept** / 4 - **Defer**: all findings are settled
