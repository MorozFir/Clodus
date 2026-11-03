---
stage: report
bolt: process-metrics-questions-93c27685
created: 2026-11-03T05:30:00Z
---

# Verification Report - process-metrics

Source: `aidlc-gate report --bolt process-metrics-questions-93c27685 --json`; the finding list is in `review-findings.md`.

## Summary

- **Bolt**: process-metrics-questions-93c27685
- **Base commit**: d97dc05b96744dbbb6176a3f836c9840ce6209c2
- **Reviewed tree**: 9f3f467efdad55605fc9f93fb0ca96c6be36f5f0
- **Review round**: 1 (fix passes used: 0 of 1)
- **Recommendation records**: CP-A (2026-11-03T03:57:52Z), CP-B (2026-11-03T04:13:30Z) and the procedural conflict c-6b1cf22ec425 resolved `test-wrong` (2026-11-03T04:19:48Z), reason `review after bolt end`
- **Last decision**: done (single-round)
- **Findings**: 13 OPEN, 0 FIXED, 0 REFUTED, 0 ACCEPTED

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 13 | 1 | done | single-round |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 0 | pass | `verification/gates/red-0-1.json` |
| red (findings) | 0 | 2 | 3 | fail: the test plan lists no finding-linked tests for the amendment epoch; the phase moved on with `lock` | `verification/gates/red-0-2.json` |
| green | 0 | 1 | 0 | pass | `verification/gates/green-0-1.json` |

- Changed-line coverage: 0.9491 (threshold 0.8)

## Findings by Status

### OPEN (all 13; none settled yet)

Open load-bearing: f-56de01159c23. Need decision: f-9735be37963b, f-9da8dc1ca141. Need disposition: f-59554502c96e, f-9f449d436aa2.

- f-56de01159c23 (medium, confirmed, ac-not-met) and f-59554502c96e (medium, confirmed): symlinked bolt or intent directory is silently dropped or followed, not refused.
- f-9f449d436aa2 (medium, unverified): non-ISO zone-less time text is still parsed as local time.
- f-d398ce67bae4 (low, confirmed, security): a symlinked parent directory (`memory-bank`, `intents`, `bolts`) is followed.
- f-bc5f746825b9 (low, confirmed): symlinked markdown files below an intent are skipped silently.
- f-2aacfdb149d5 (low, predates): symlinked intent directory refused as "not found".
- f-79b17192c9e0, f-c38fe2ff19cf (medium, advisory, pre-existing): escalation and autonomy-change lines inflate `questions.skipped_lines`.
- f-9735be37963b (low): f-93ebe9161085 settled `accepted` without a closing test.
- f-9da8dc1ca141 (low): wave durations stay fractional.
- f-d6766433911f, f-ea18779ffbaa (low): shallow-file read errors and git stderr dropped from the refusal.
- f-e0a70932f7a6 (info): repeated-answer exemption depends on warning wording.

### FIXED / REFUTED / ACCEPTED

None.

### Pre-existing

f-2aacfdb149d5, f-79b17192c9e0, f-c38fe2ff19cf.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 635 files | CP-B recommendation |
| 2 | amendment | c-6b1cf22ec425 | `integrations/specsmd/src/metrics/metrics-accuracy.test.ts` (two `delete` statements replaced for the `no-dynamic-delete` lint rule; behaviour unchanged) | coordinator (procedural) |

## Residual Risks

- Symlinked directories (bolt, intent, `memory-bank` parents, markdown files) are not refused, only symlinked files are (f-56de01159c23, f-59554502c96e, f-d398ce67bae4, f-bc5f746825b9).
- Zone-less non-ISO time text depends on the machine zone (f-9f449d436aa2).
- `questions.skipped_lines` counts valid escalation and autonomy-change lines (f-79b17192c9e0, f-c38fe2ff19cf).
- f-93ebe9161085 (even-count median) has no closing test.

## Manual Criteria

- `metrics-accuracy-fixes#AC-3`, recording part: each of the 20 finding ids is listed in `vc-03-implementation-notes.md`; pending CP-C.

## CP-C Options

Recommendations:

1. f-56de01159c23, f-59554502c96e, f-d398ce67bae4, f-bc5f746825b9 (one root cause, AC-2 "symlinks are refused"): fix pass for f-56de01159c23 (load-bearing `ac-not-met`); f-59554502c96e, f-d398ce67bae4 and f-bc5f746825b9 share the fix and may be added to the pass. Alternative: defer all four with the follow-up "refuse symbolic links on the path from the work tree root".
2. f-9f449d436aa2: defer (follow-up: accept only ISO 8601 date-times).
3. f-2aacfdb149d5, f-79b17192c9e0, f-c38fe2ff19cf: accept as pre-existing, advisory.
4. f-9735be37963b: decide f-93ebe9161085 (add a test of `buildBaselineReport` over an even number of sets in a follow-up, or accept as a limit); defer.
5. f-9da8dc1ca141: accept (durations of questions rounded; wave durations are derived from millisecond times); decision required.
6. f-d6766433911f, f-ea18779ffbaa, f-e0a70932f7a6: defer (low and info).

Commands:

1 - **Approve**: `aidlc-gate checkpoint --bolt <id> --name report --approved-by <human>`, then `aidlc-gate complete-check --bolt <id>` and `node .specsmd/aidlc/scripts/bolt-complete.cjs <bolt-id>`
2 - **Fix pass**: `aidlc-gate fix-pass --bolt <id> --finding <f-id>[,<f-id>...] --approved-by <human>`
3 - **Accept**: `aidlc-gate finding accept --bolt <id> --finding <f-id> --kind accepted --rationale <text> --approved-by <human>`
4 - **Defer**: `aidlc-gate finding accept --bolt <id> --finding <f-id> --kind deferred --follow-up <text> --rationale <text> --approved-by <human>`
