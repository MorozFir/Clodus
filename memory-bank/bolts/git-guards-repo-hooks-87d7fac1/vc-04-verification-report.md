---
stage: report
bolt: git-guards-repo-hooks-87d7fac1
created: 2026-10-11T12:40:00Z
---

# Verification Report - git-guards

Source: `aidlc-gate report --bolt git-guards-repo-hooks-87d7fac1 --json`; the finding list is in `review-findings.md`.

## Summary

- **Bolt**: git-guards-repo-hooks-87d7fac1
- **Base commit**: 3761e87313c6303806589cec766d7b78e8edf69f
- **Reviewed tree**: 233143121dbf9a8f76ee13f630ed3f344b6b2384 (green round 1, attempt 1)
- **Rounds**: 2 (extra rounds granted: 1)
- **Last decision**: done (clean)
- **Findings**: 0 OPEN, 4 FIXED, 3 REFUTED, 12 ACCEPTED (19 in total; none critical or high, 10 medium, 9 low)

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 14 | 0 | done (after human dispositions of 4 needs-decision findings) | clean |
| 2 | ok | ok | ok | 5 new, 4 resolved | 0 | done | clean |

Round 2 is the extra round granted at the report stage to fix four advisory findings.

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 0 | pass; 92 planned tests, 59 `not-implemented`, 33 `assertion` | `verification/gates/red-0-1.json` |
| green | 0 | 1 | 3 | fail; coverage step, 1 of 3288 tests failed under heavy host load | `verification/gates/green-0-1.json` |
| green | 0 | 2 | 0 | pass | `verification/gates/green-0-2.json` |
| red (findings) | 1 | 1 | 0 | pass; 6 repro tests | `verification/gates/red-1-1.json` |
| green | 1 | 1 | 0 | pass | `verification/gates/green-1-1.json` |

- Changed-line coverage: 0.8532 (green 0-2), 0.858 (green 1-1); threshold 0.8
- Stability runs: 3, flaky tests: none
- Mutation (advisory): not run
- A green run between attempts 1 and 2 was killed by the host memory reaper; it produced no report and did not count as a gate result.

## Findings by Status

### OPEN

None.

### FIXED

- f-c941fb3d7a3a (medium) hooks-config misses rename-section / remove-section and `--value` forms; repro test `git-rules-hooks-r1.test.ts`, round 1
- f-e57f04fc4503 (medium) same root as f-c941fb3d7a3a; repro test `git-rules-hooks-r1.test.ts`, round 1
- f-b6a373cdfe55 (medium) hooks-config did not cover `include.path`; repro tests in `git-rules-hooks-r1.test.ts`, round 1
- f-d4effd77dc0e (low) pre-commit accepted on any symbolic-ref failure; repro tests in `git-hook-r1.test.ts`, round 1

### REFUTED

- f-77c3ddaecd3d (medium) role runs may run `hooks uninstall`: not required by the stories (EC-6 allows `aidlc-git hooks ...`)
- f-8d76b3f98737 (low) `hooks install` with non-executable hook files: not required by the stories; `status` reports `incomplete`
- f-ffa5745b227c (low) no `pre-merge-commit` hook: not required by FR-17 (`commit-msg` runs for merges)

### ACCEPTED

All approved by Egor Morozov (standing delegation).

- f-1837d68ef390 (accepted) stale marker removal by `hooks uninstall` is the intended cleanup
- f-d1d9f9e6649e (accepted) template-line heuristic of the cleanup resolution is documented in D8
- f-6a63b234e8d2 (deferred) shared local scope and build prerequisite; follow-up: documentation in `git-workflow-docs-guides-87d7fac1`
- f-792316542899 (deferred) hook files and built entry live in the work tree; mitigation: `hooks status`, remote branch protection
- f-7bc97a60a695, f-89600ed36b46 (deferred) merge editor template and localized templates in the cleanup resolution; follow-up: recognise them in `commit-msg`
- f-2896a1461918 (deferred) the missing-message-file test does not assert the usage text; follow-up: strengthen the oracle
- f-124fcc11e120, f-8f0912731756, f-27375a093bcc, f-67367c024222, f-f84eb06f57e3 (deferred) indirect bypasses of the `hooks-config` rule (option abbreviations, `rename-section` into `include`, `GIT_CONFIG_*` environment forms); follow-up: Bash guard parsing hardening; the guard is best effort and `hooks status` reports a changed installation

### Pre-existing

None.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 243 files | CP-B Egor Morozov |
| 2 | extension | f-b6a373cdfe55, f-c941fb3d7a3a, f-d4effd77dc0e, f-e57f04fc4503 | `src/hook/git-hook-r1.test.ts`, `src/hook/git-rules-hooks-r1.test.ts` | gate (`red --findings`, `lock`) |

No conflicts, no amendments.

## Residual Risks

- The hooks are skipped by `git commit --no-verify` outside the Bash guard, by a clone that did not run `hooks install`, and by edits of the hook files; nothing is installed implicitly (FR-17). `hooks status` reports `changed`, `missing` and `incomplete` installations.
- The Bash guard rule `hooks-config` is best effort; the deferred findings above list the known indirect forms.
- The `commit-msg` cleanup resolution is a heuristic for an unset `commit.cleanup` (D8).

## Manual Criteria

None; every criterion maps to automated tests (21 criteria, 6 properties in `vc-02-test-plan.md`).

## Decisions taken under the standing delegation (all recorded with `--approved-by "Egor Morozov"`)

- CP-A (plan with design decisions D1-D9, extended owned paths, `bolt.md` verification override), CP-B (oracle of 92 tests)
- Dispositions of 12 findings as listed above; one extra round for four advisory findings

## CP-C Options

1 - **Approve**: `aidlc-gate checkpoint --bolt git-guards-repo-hooks-87d7fac1 --name report --approved-by <human>`, then `complete-check` and `bolt-complete.cjs`
2 - **Fix now**: no extra round is left (`max_extra_rounds` 1 used)
3 - **Accept** / 4 - **Defer**: no finding is waiting for a disposition
