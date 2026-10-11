---
stage: report
bolt: git-skill-wiring-skills-87d7fac1
created: 2026-10-11T02:46:00Z
---

# Verification Report - git-skill-wiring

Written from the output of `aidlc-gate report --bolt git-skill-wiring-skills-87d7fac1 --json`; the finding list is in
`review-findings.md`.

## Summary

- **Bolt**: git-skill-wiring-skills-87d7fac1
- **Base commit**: d5adaa8a49e58b649029708a33c499724501def1
- **Reviewed tree**: 2796b00c6a11d2d44816ea67a99040151e11fb94 (green-1-1)
- **Rounds**: 2 (extra rounds granted: 0)
- **Last decision**: done (clean)
- **Findings**: 0 OPEN, 7 FIXED, 2 REFUTED, 16 ACCEPTED (25 total: 3 high, 4 medium, 18 low)

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 13 | 2 | fix | open-load-bearing (after decisions on `f-27b9620de452`, `f-7cc1606960d0`) |
| 2 | ok | ok | ok | 12 | 0 | done | clean (after decision on `f-c656d7809036`) |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 3 | fail; two fast-check property tests classified `panic` | `verification/gates/red-0-1.json` |
| red | 0 | 2 | 0 | pass; 26 tests, class `assertion` | `verification/gates/red-0-2.json` |
| green | 0 | 1 | 0 | pass | `verification/gates/green-0-1.json` |
| red (findings) | 1 | 1 | 3 | fail; no finding-linked tests for the epoch | `verification/gates/red-1-1.json` |
| red (findings) | 1 | 2 | 3 | fail; load-bearing findings without an epoch 3 repro test | `verification/gates/red-1-2.json` |
| red (findings) | 1 | 3 | 0 | pass; 7 findings linked | `verification/gates/red-1-3.json` |
| green | 1 | 1 | 0 | pass | `verification/gates/green-1-1.json` |

- Changed-line coverage: 0 (threshold overridden to 0 in `bolt.md`; the deliverables are markdown, yaml, patches and
  vendored scripts outside the instrumented TypeScript)
- Stability runs: 3, flaky tests: none
- Mutation: not run (advisory, no tool)

## Findings by Status

### OPEN

None.

### FIXED

- `f-28143bc2e40a`, `f-bb2cc428cc01` (high): `bolt-complete.cjs` ran `commit` and `integrate` in one directory; repro
  tests `vendored-git-wiring-fix-round-1.test.ts` and `...-1b.test.ts` (bolt-start step 10); fixed in round 1.
- `f-61f8c3ab31ca`, `f-758a5306fc8e`, `f-962fe48e5358` (medium), `f-9a64e1265e2a`, `f-a9e84869e47d` (low): skill text of
  `review.md`, `bolt-start.md`, `project-init.md`, `build.md`; repro tests in `vendored-git-wiring-fix-round-1b.test.ts`.

### REFUTED

- `f-693bd78e9fdd`: `bolt_integration: pr` makes `integrate` exit 0 without merging - not required by the stories.
- `f-9b6930192be6`: parallel bolts conflict on `construction-log.md` at integrate - not required by the stories.

### ACCEPTED

Decided by Egor Morozov (standing delegation of the bolt).

- `f-27b9620de452` (high, deferred): `aidlc-git commit --stage inception` covers only the intent directory; bolt-plan
  step 10 commits `memory-bank/bolts` with a plain Conventional Commit meanwhile. Follow-up (git-cli-hardening): include
  the bolt directories in the stage paths, then drop the plain commit.
- `f-7cc1606960d0` (deferred): a failed git step cannot be rerun through the script; the script prints the retry
  commands and bolt-start step 10 documents them. Follow-up: optional git-only rerun mode.
- `f-c656d7809036` (medium, deferred): unit and intent status cascade of parallel bolts of one unit is computed from
  the bolt worktree snapshot. Follow-up: recompute against the topic branch after integrate; document the
  `status-integrity` recheck.
- `f-622d3ba6a3c6` (deferred): bolt-start step 10 does not say that `integrate` removes the bolt worktree and that the
  completed row of the construction log is written before the script. Follow-up: skill wording.
- `f-233c65a40203`, `f-6ba2f6afa776`, `f-91e80b9079b0` (deferred): wording of the skip conditions of the review and
  bolt-plan commit steps; retry commands when the git step is skipped for story errors.
- `f-5a8ee01a089f` (deferred): no dedicated regression tests for four advisory fixes of `bolt-complete.cjs`.
- `f-b375b2b8f305`, `f-d9d077f6ab67`, `f-e465ef5b8f12`, `f-968662b450a3` (accepted): fixed in fix round 1, verified
  resolved in round 2.
- `f-31f012610ad7`, `f-89bf08fc1b76`, `f-e443711a67da` (accepted): stray test-runner listings removed from the
  repository root in the report commit.
- `f-637d721db747` (accepted): implementation notes corrected.

### Pre-existing

None.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 244 files | CP-B Egor Morozov |
| 2 | extension | f-28143bc2e40a, f-bb2cc428cc01 | `vendored-git-wiring-fix-round-1.test.ts` | gate |
| 3 | extension and amendment | f-28143bc2e40a, f-bb2cc428cc01, f-61f8c3ab31ca, f-758a5306fc8e, f-962fe48e5358, f-9a64e1265e2a, f-a9e84869e47d; conflict c-6780cfd0ece5 (`test-wrong`) | `vendored-git-wiring-fix-round-1b.test.ts`, `vendored-git-wiring-construction.test.ts` (fixtures record `git.topic_worktree`) | Egor Morozov |

## Residual Risks

- Bolt directories of an intent are committed by a plain `git commit` in bolt-plan step 10 until the CLI covers them
  (`f-27b9620de452`).
- Unit and intent completion statuses of parallel bolts of one unit can stay `in-progress` after both bolts are
  integrated (`f-c656d7809036`); `status-integrity.cjs` detects it.
- A failed git step of `bolt-complete.cjs` is retried by hand with the printed commands (`f-7cc1606960d0`).
- The wiring is proven by text assertions and a fake `aidlc-git`; no test runs the real CLI end to end.

## Manual Criteria

None; every criterion maps to a test.

## CP-C Options

1 - **Approve**, 2 - **Fix now**, 3 - **Accept**, 4 - **Defer**. Approved by Egor Morozov under the standing delegation
of the bolt (all findings settled by dispositions above, no open load-bearing finding).
