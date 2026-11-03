---
stage: report
bolt: git-model-merge-request-93c27685
created: 2026-11-03T00:55:00Z
---

# Verification Report - git-model

## Summary

- **Bolt**: git-model-merge-request-93c27685
- **Base commit**: 3fcd746086ab91623961b50180079d2c11b1244c
- **Reviewed tree**: 66c5be7cea835e4577e2647b5acdbabd48e6a4da
- **Review round**: 1 (fix passes used: 0 of 1)
- **Recommendation records**: CP-A (plan) and CP-B (tests) recorded by recommendation, reason `review after bolt end`; procedural conflict c-afccf59984cc resolved `test-wrong` (reason `review after bolt end`)
- **Last decision**: done (single-round)
- **Findings**: 5 OPEN, 0 FIXED, 0 REFUTED, 0 ACCEPTED

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 5 | 0 | done | single-round |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 3 | fail (traceability block not valid YAML) | `verification/gates/red-0-1.json` |
| red | 0 | 2 | 0 | pass | `verification/gates/red-0-2.json` |
| green | 0 | 1 | 3 | fail (lint: no-unnecessary-type-assertion, 2 errors in a locked test) | `verification/gates/green-0-1.json` |
| green | 0 | 2 | 0 | pass | `verification/gates/green-0-2.json` |

- Changed-line coverage: 0.9648 (threshold 0.8)
- Stability runs, flaky tests, mutation: see `verification/gates/green-0-2.json`

## Findings by Status

### OPEN

- f-75fbe56f03ba (medium): no test observes that finish/prepare/release pass the configured limits and the file list to the merge request file (`commands/topic-file.ts`, `commands/flow.ts` wiring). Recommendation: defer; add command-level tests.
- f-5cb69fa7573a (low): the limit counts UTF-16 code units; `publish` refuses an argv element of 131072 UTF-8 bytes, so a raised `body_max_length` or non-ASCII paths can produce a body that `publish` refuses. Recommendation: defer; bound the limit or test bytes in the fit check.
- f-607bcf1bf612 (low): AC-1 can be read as both condensations applying together; the code applies them stepwise until the body fits (plan design item 3). Recommendation: accept as the documented reading; tighten the criterion wording at the next inception.
- f-8fab3a6c0d02 (low): the last fallback line is longer than the `None.` text, so a limit that fits the text without changes can be refused. Recommendation: defer; add `None.` as the last fallback.
- f-c5468086de25 (low): the refusal message states that the text without the change list exceeds the limit when only the total line misses. Recommendation: defer together with f-8fab3a6c0d02.

### FIXED

None.

### REFUTED

None.

### ACCEPTED

None.

### Pre-existing

None.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 624 files | CP-B recommendation (coordinator) |
| 2 | amendment | c-afccf59984cc | integrations/specsmd/src/git/finish/pull-request-file.test.ts | coordinator (procedural, review after bolt end) |

## Residual Risks

- The five OPEN findings above; none is load-bearing and `decide` returned `done`.
- The body limit is measured in UTF-16 code units, not in the bytes `publish` checks (f-5cb69fa7573a).
- Scope extension: `commands/topic-file.ts`, `commands/flow.ts` and their test files were added to `owned_paths` by the coordinator for the wiring.
- The test author added `merge_request` to the key list of `config/project-config.test.ts` (another story) before the lock.

## Manual Criteria

None.

## CP-C Options

1 - **Approve**: record `aidlc-gate checkpoint --bolt git-model-merge-request-93c27685 --name report --approved-by <human>`, then run `aidlc-gate complete-check` and `node .specsmd/aidlc/scripts/bolt-complete.cjs git-model-merge-request-93c27685`
2 - **Fix pass**: not available; no finding is a confirmed `high`/`critical` security finding or a load-bearing `ac-not-met` finding
3 - **Accept**: `aidlc-gate finding accept --bolt <id> --finding <f-id> --kind accepted --rationale <text> --approved-by <human>`
4 - **Defer**: `aidlc-gate finding accept --bolt <id> --finding <f-id> --kind deferred --follow-up <text> --rationale <text> --approved-by <human>`
