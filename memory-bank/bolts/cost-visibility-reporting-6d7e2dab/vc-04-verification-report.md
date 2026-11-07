---
stage: report
bolt: cost-visibility-reporting-6d7e2dab
created: 2026-11-07T20:42:28Z
---

# Verification Report - Cost visibility

## Summary

1. Bolt: cost-visibility-reporting-6d7e2dab; base_commit: 402e06cb3d8f709ab4c76aa005c9866ae46b7db3.
2. Passing green reviewed_tree: f8e69f47f63936b81b056d8b622d1bd85c30f903; implementation commit: a49ba07cc6094fa7fc903573d225419858926927; review stage commit: bfb96593785bca53f4bf99d3e4a9b7f3ff58b0f5.
3. One review round; fix_passes_used: 0, max_fix_passes: 1.
4. `decide`: exit_code 0, decision `done`, reasons `[single-round]`, phase `reporting`. This closes review, not the unresolved completion decisions.
5. Findings: OPEN 3, FIXED 0, REFUTED 0, ACCEPTED 0; high 1, medium 1, low 1. Open load-bearing: f-4205902beade. CP-C and completion remain pending.

## Round 1

1. security: ok, no findings.
2. functional: ok, high 1 and low 1.
3. edge-case: ok, medium 1.
4. Independent verdicts confirmed all three; tally exit_code 0. No verifier failures and no open conflict. No additional review round is planned.

## Gate results

1. red-0-1: exit_code 3. Two fixed-seed properties genuinely failed but fast-check wrapped their errors as class panic; one pre-existing rejection guard passed. Original report and counterexamples remain preserved.
2. red-0-2: exit_code 0, failing_tests [], problems []. Outer property failures were represented as assertions without changing generators/assertions; the unchanged initially passing guard was retained as auxiliary evidence outside the red selection.
3. red-0-3: exit_code 0, failing_tests [], problems [], following the authorized default-shape compatibility amendment.
4. Initial lock: epoch 1, files 680. Rejected lock history retained at verification/gates/test-lock-rejected-0-1.json.
5. Amendment lock: exit_code 0, epoch 2, files 680, amendment true, warnings [].
6. green-0-1: exit_code 0, failing_tests [], flaky_tests [], problems []. Tamper/build/typecheck/lint/full test/coverage passed. Stability: runs 3, tests 25, unreported 0. Mutation skipped, reason `not configured` (project advisory configuration).
7. Changed lines: 392/416, ratio 0.9423, threshold 0.8, pass. Changed branches: 139/167, ratio 0.8323, threshold 0.75, pass.
8. Latest standalone build, typecheck, lint and full format:check passed before green. No independent heavy suite was run alongside the gates; the coordinator granted exclusive windows. All heavy descendants completed before review.

Reports are the immutable evidence under verification/gates/. Gate report aggregation: `aidlc-gate report --bolt cost-visibility-reporting-6d7e2dab --json`.

## Findings by status

### OPEN

1. **f-4205902beade**, high, ac-not-met, confirmed and load-bearing: crossing event leaves finish integration with an untracked file. `finishRun` persists cost-warning.json before real integration; integration persistence commits model-runs.jsonl and existing coordinator events, then the clean-worktree guard refuses the new warning path. The injected integration test does not exercise this guard. Recommendation: eligible single fix pass with a real integration-boundary regression and explicit persistence of warning metadata. Keep cleanliness enforcement unchanged.
2. **f-0125236cc333**, medium, unhandled-null, confirmed: a transcript with one known TTL member and absent aggregate is normalized into a complete aggregate; the report can show a known rate/remainder when those figures are unknown. Recommendation: defer to a follow-up preserving incomplete TTL knowledge end-to-end with a regression test. Its category/severity remain as independently reported; it is not an eligible load-bearing ac-not-met finding under the current fix-pass policy.
3. **f-9f3d49c49130**, low, weak-assertion, confirmed: the status test accepts both WARNING and no warning, and JSON field names, without asserting the actual warning boolean. Recommendation: accept as a documented oracle limitation or defer a focused test improvement asserting above/below threshold text and parsed JSON state. The runtime warning branch was traced, but the present assertion alone would not detect that regression.

### FIXED / REFUTED / ACCEPTED

None. No human dispositions have been recorded. All three are introduced findings, not pre-existing observations. Full unchanged details and evidence are in review-findings.md and verification/findings.json.

## Recommendation records and lock history

1. CP-A plan: coordinator recommendation, 2026-11-07T18:31:21Z, single-review.recommendation, review after bolt end.
2. CP-B rejection: coordinator recommendation, 2026-11-07T18:58:16Z, existing default-shape compatibility correction. Only expected cost default 20 and every-key override 1.25 were added; existing test names/checks retained.
3. CP-B tests: coordinator recommendation, 2026-11-07T19:19:06Z, review after bolt end.
4. Conflict c-c3a3b3c1fac7: resolved test-wrong by coordinator recommendation at 2026-11-07T19:25:33Z. Exactly five require-await callbacks became equivalent Promise.resolve/Promise.reject callbacks; asynchronous rejection/arguments/assertions/names retained.
5. Epoch 2 amendment records that conflict and warning.test.ts, approved_by recommendation. The coordinator authorized direct amendment lock using the existing last_red_pass, without a new red attempt, repeated CP-B or budget/threshold changes.

## Residual risks and manual evidence

1. The high integration regression must be fixed or explicitly disposed of by the human before completion. Passing green did not expose the real integration guard failure.
2. Partial TTL normalization and the weak status oracle remain confirmed unresolved risks until CP-C disposition.
3. Orca notification means a supported coordinator message, not a desktop-toast guarantee. Missing ownership/send failure preserve a durable warning; logical idempotence does not promise exactly-once remote delivery. No real external notification was sent in verification.
4. Known provider TTL multipliers have primary provenance in the plan and mirrored docs. Unknown remainder factor 1.25 is a compatibility estimate, and subscription totals are notional. Actual invoices/modifier stacking are not verified here.
5. All eight story criteria have automated traceability entries, with no gate-listed manual criteria. Production scheduler discovery, external pricing provenance and delivery limitations additionally received read-only review/documentation checks; no live-service result is claimed.
6. Mandatory roles used separate native contexts with the frozen gpt-6.1-sol assignment and client_effort null. Precise usage/effort metrics were unavailable and are not invented.

## CP-C options

1 - **Fix pass (recommended)**: select f-4205902beade with the human-only `aidlc-gate fix-pass --bolt cost-visibility-reporting-6d7e2dab --finding f-4205902beade --approved-by <human>`. Author a failing real integration-boundary test, prove red, lock, implement metadata persistence and pass green. Before changes, authorize the precise necessary scope extension to integrations/specsmd/src/run/integration.ts (and integration.test.ts only if the fixture cannot stay under already-owned run/cost/** or finish.test.ts). Do not exempt warning files from cleanliness/trust checks.
2 - **Accept**: human disposition for an advisory finding, with rationale. Suggested candidate: f-9f3d49c49130, documenting the exact test limitation.
3 - **Defer**: human disposition with rationale and concrete follow-up. Suggested candidate: f-0125236cc333, preserving unknown partial TTL metadata with a regression. Deferring the high integration failure also needs an explicit human decision and leaves the documented runtime limitation.
4 - **Approve completion after settlement**: only after the selected fix pass and every disposition, update this report and record the report checkpoint through the coordinator, run complete-check, then the authorized bolt-complete.cjs command and commit stage complete. No checkpoint approval is implied by this draft.
