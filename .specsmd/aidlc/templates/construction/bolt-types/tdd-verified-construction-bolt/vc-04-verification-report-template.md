---
stage: report
bolt: {bolt-id}
created: {YYYY-MM-DDTHH:MM:SSZ}
---

# Verification Report - {unit-name}

Write this report from the output of `aidlc-gate report --bolt <id> --json`. Quote gate values as reported; the
detailed finding list is in `review-findings.md`, rendered by the gate.

## Summary

- **Bolt**: {bolt-id}
- **Base commit**: {base_commit}
- **Reviewed tree**: {reviewed_tree of the last passing green gate}
- **Review round**: 1 (fix passes used: {n} of {max_fix_passes})
- **Recommendation records**: {CP-A, CP-B, gate resumes, procedural conflicts recorded with reason `review after bolt end`}
- **Last decision**: {done | escalate} ({reason codes})
- **Findings**: {n} OPEN, {n} FIXED, {n} REFUTED, {n} ACCEPTED

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | {ok/failed} | {ok/failed} | {ok/failed} | {n} | {n} | {done/escalate} | {reason codes, e.g. single-round} |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | {r} | {a} | {code} | {pass/fail; classes} | `verification/gates/red-{r}-{a}.json` |
| green | {r} | {a} | {code} | {pass/fail; failing step} | `verification/gates/green-{r}-{a}.json` |

- Changed-line coverage: {value} (threshold {value}); changed-branch coverage: {value} (threshold {value})
- Stability runs: {n}, flaky tests: {list or none}
- Mutation ({off/advisory/gate}): {surviving mutants or not run}

## Findings by Status

### OPEN

{Findings still OPEN, including advisory ones, with id, severity, title and why they remain open, or "None"}

### FIXED

{id, severity, title, repro tests, round fixed}

### REFUTED

{id, title, refutation grounds}

### ACCEPTED

{id, kind (accepted or deferred), rationale, follow-up, approved by}

### Pre-existing

{Findings with origin predates_change; advisory only}

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | {n} files | CP-B {human} |
| {n} | {extension or amendment} | {finding ids or conflict id} | {files} | {gate or human} |

## Residual Risks

- {Risk that remains after the loop, why it is acceptable or how it is tracked}

## Manual Criteria

- `{story-slug}#EC-{n}`: {how it was checked at CP-C and the result, or "pending"}

## CP-C Options

Present these options to the human; completion runs only after option 1.

1 - **Approve**: record `aidlc-gate checkpoint --bolt <id> --name report --approved-by <human>`, then run
    `aidlc-gate complete-check --bolt <id>` and `node .specsmd/aidlc/scripts/bolt-complete.cjs <bolt-id>`
2 - **Fix pass**: `aidlc-gate fix-pass --bolt <id> --finding <f-id>[,<f-id>...] --approved-by <human>` for confirmed
    `high`/`critical` security findings or load-bearing `ac-not-met` findings; the green gate of the pass re-checks them
    and returns to this report
3 - **Accept**: `aidlc-gate finding accept --bolt <id> --finding <f-id> --kind accepted --rationale <text> --approved-by <human>`
4 - **Defer**: `aidlc-gate finding accept --bolt <id> --finding <f-id> --kind deferred --follow-up <text> --rationale <text> --approved-by <human>`
