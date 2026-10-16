---
stage: report
bolt: git-skill-wiring-ordinal-cleanup-87d7fac1
created: 2026-10-10T18:05:00Z
---

# Verification Report - git-skill-wiring

Written from the output of `aidlc-gate report --bolt git-skill-wiring-ordinal-cleanup-87d7fac1 --json`; the detailed finding list is in `review-findings.md`.

## Summary

- **Bolt**: git-skill-wiring-ordinal-cleanup-87d7fac1
- **Base commit**: e9a74df5f8d8b3801035ab5cea680e8124d59f7e
- **Reviewed tree**: bc4c2141326f036921a3f99a0dcaf5d28a3a85c5
- **Rounds**: 2 (extra rounds granted: 1)
- **Last decision**: done (clean)
- **Findings**: 0 OPEN, 3 FIXED, 0 REFUTED, 14 ACCEPTED (total 17)

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 8 | 1 | escalate | decision-needed |
| 2 | ok | ok | ok | 9 | 0 | done | clean |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 0 | pass; 7 planned tests, class assertion | `verification/gates/red-0-1.json` |
| green | 0 | 1 | 0 | pass | `verification/gates/green-0-1.json` |
| red | 1 | 1 | 0 | pass; mode findings | `verification/gates/red-1-1.json` |
| green | 1 | 1 | 0 | pass | `verification/gates/green-1-1.json` |

- Changed-line coverage: 0 (threshold 0, bolt override: production files are markdown, yaml, patches and vendored scripts)
- Stability runs: per project configuration, no flaky tests reported
- Mutation: advisory, not run

## Findings by Status

### OPEN

None.

### FIXED

- f-799f5898364b (medium): bolt-plan and units still showed unhashed bolt and intent ids; fixed in round 1 extra round, repro tests in `vendored-ids-findings-docs.test.ts`.
- f-4eb60d29bde7 (low): new script comments English-only; Russian lines added; test in `vendored-ids-findings-scripts.test.ts`.
- f-a4d4882323db (info): ordinal guard bypassed by a trailing slash; guard extended; test in `vendored-ids-findings-scripts.test.ts`.

### REFUTED

None.

### ACCEPTED

Approved by Egor Morozov.

- Accepted: f-14e1c6cc2322, f-24ac69209a60, f-85ed2a883f6a (test weaknesses covered by passing findings tests), f-22c8902e0278 (claim in notes corrected in round 1), f-434844fa6504 (predates the bolt).
- Deferred to bolt git-skill-wiring-skills-87d7fac1: f-0c05f9ac9848 and f-db342c0b9936 (CLAUDE.md section 3 branch pattern with the bolt segment without hash; story id examples without ordinal suffix); f-4d2b073fd134, f-c432036b6ab4, f-cca4a635d53e, f-8081a828b0d7, f-05ad158622f0, f-d9ebf548c8d6, f-df3eb13b3dc1 (validator `--fix` paths, bolt-complete partial failure, stale template examples, id checks).

### Pre-existing

- f-434844fa6504: story prefix fuzzy match in `bolt-complete.cjs` (advisory).

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 189 files | CP-B Egor Morozov |
| 2 | extension | f-14e1c6cc2322, f-24ac69209a60, f-4eb60d29bde7, f-799f5898364b, f-85ed2a883f6a, f-a4d4882323db | `vendored-ids-findings-docs.test.ts`, `vendored-ids-findings-scripts.test.ts` | gate |

## Residual Risks

- Deferred findings listed above are tracked as follow-ups for git-skill-wiring-skills-87d7fac1.
- CLAUDE.md section 3 branch pattern still lists the bolt id and the intent id separately until the follow-up.

## Manual Criteria

- `replace-ordinal-examples#AC-2`: passes before the change; covered by the regression test "stage artifact names are not reported"; result: pass in green gates.
- `reject-numeric-ids-in-scripts#AC-3`: passes before the change; covered by regression tests with symbolic and hashed ids; result: pass in green gates.

## CP-C Options

1 - **Approve**; 2 - **Fix now**; 3 - **Accept**; 4 - **Defer**. No finding is open, so the coordinator authorised approval without a further question.
