---
stage: report
bolt: research-gateway-guard-leak-hardening
created: 2026-10-16T01:20:00Z
---

# Verification Report - research-gateway

## Summary

- **Bolt**: research-gateway-guard-leak-hardening
- **Base commit**: e4e4da5daec2b064a4808b08d6b2154ee68288b7
- **Reviewed tree**: 79e078b40f45615bcd3d5aaf1678974c16359393
- **Rounds**: 1 (extra rounds granted: 0)
- **Last decision**: done (clean)
- **Findings**: 0 OPEN, 0 FIXED, 1 REFUTED, 3 ACCEPTED

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 4 | 0 | done | clean |

The round first escalated with `decision-needed`; after the human dispositions below, `decide` returned `done` (`clean`).

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 3 | fail; regression tests of the story criteria passed (class `passed`) | `verification/gates/red-0-1.json` |
| red | 0 | 2 | 3 | fail; criteria of the plan not in the traceability block | `verification/gates/red-0-2.json` |
| red | 0 | 3 | 0 | pass; 11 planned tests, class `assertion` | `verification/gates/red-0-3.json` |
| green | 0 | 1 | 0 | pass; build, lint, test, stability pass | `verification/gates/green-0-1.json` |

- Changed-line coverage: 0.9394 (threshold 0.8); changed-branch coverage: not available for this format (threshold skipped)
- Stability runs: 3 over 23 tests, flaky tests: none
- Mutation (advisory): not configured

## Findings by Status

### OPEN

None.

### FIXED

None. The three deferred findings of `research-gateway-guard` (`f-01d987c69ba6`, `f-085a516ecda6`, `f-091c57d0a956`) are fixed by this bolt through the repro tests `leak-hardening#AC-1`, `#AC-2`, `#AC-3`; their ledger entries belong to the bolt `research-gateway-guard`.

### REFUTED

- `f-475c81058600` (low): newline, U+2028/U+2029 and bidirectional runes in a repository path reach the reason. Refuted as not required by the spec: the plan keeps `\n` and `\t`.

### ACCEPTED

- `f-379304053182` (info), deferred: same topic as `f-475c81058600`. Follow-up: neutralise newline, U+2028/2029 and bidi runes in repo-path reasons. Approved by Egor Morozov.
- `f-a380b26623bd` (low), deferred: the fragment scan matches the raw field only, not the percent-decoded and `+`-as-space spellings. Follow-up: fragment scan over decoded spellings with an index cost bound. Approved by Egor Morozov.
- `f-f91a88b3c3bd` (low), accepted: `TestCheckQuery_ShortLibraryAndVersionPass` is not in the traceability block; it passes by design as a regression guard and the red gate admits only failing tests. Approved by Egor Morozov.

### Pre-existing

None.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 245 files | CP-B Egor Morozov |

## Residual Risks

- Fragment scan of query fields is raw only (`f-a380b26623bd`); tracked in the deferred follow-up.
- Newline and Unicode line or bidi controls stay in repository-path reasons (`f-379304053182`); tracked in the deferred follow-up.
- Fields are scanned each on its own; content split across `Text`, `Library` and `Version` is not matched (reported as an unknown by two verifiers; the criteria do not cover it).

## Manual Criteria

None.

## CP-C Options

1 - **Approve**: `aidlc-gate checkpoint --bolt research-gateway-guard-leak-hardening --name report --approved-by <human>`, then `aidlc-gate complete-check` and `bolt-complete.cjs`
2 - **Fix now**: one extra round for the listed findings
3 - **Accept**: `aidlc-gate finding accept ... --kind accepted`
4 - **Defer**: `aidlc-gate finding accept ... --kind deferred --follow-up <text>`
