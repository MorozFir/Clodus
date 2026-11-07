---
stage: report
bolt: approval-binding-digest-6d7e2dab
created: 2026-11-07T20:13:37Z
---

# Verification Report - approval-binding

## Summary

- Bolt: approval-binding-digest-6d7e2dab.
- Base commit: 402e06cb3d8f709ab4c76aa005c9866ae46b7db3.
- Reviewed tree: e3c5e8c7708580ed89b2722bb1de567c173216f2.
- One review round; fix_passes_used 0 of max_fix_passes 1.
- Decision: `done`, reasons `["single-round"]`, exit_code 0; phase reporting.
- Findings from the actual gate report: total 1, OPEN 0, FIXED 0, REFUTED 0, ACCEPTED 1; medium 1, all other severities 0. open_load_bearing [], needs_decision [], needs_disposition [].
- CP-C was approved by morozfir at 2026-11-07T20:21:34Z (decided_by human, rule human); the finding was deferred by the same human at 20:21:33Z. Completion checks and the completion script remain pending at this report-stage record.

## Recommendation Records for CP-C Review

1. CP-A plan: 2026-11-07T18:30:23Z, approved_by recommendation, decided_by coordinator, level assisted, rule single-review.recommendation, reason review after bolt end.
2. CP-B tests: 2026-11-07T19:13:34Z, same recommendation fields and reason.
3. Procedural conflict c-48174a26dc7f: unsafe asymmetric matcher assignment in a locked bridge assertion; resolved test-wrong by coordinator recommendation at 2026-11-07T19:20:18Z. Amendment separates the identical id regex assertion, retaining both backend cases and every details/digest assertion. No artificial red or repeated CP-B.
4. Timeout resource contention was reported to the coordinator; retries used explicitly granted windows. No timeout, suite, coverage or stability setting changed. No gate resume or additional review round was used.

## Rounds

1. Round 1: security ok, functional ok, edge-case ok; failed_roles []. Security and functional reported zero findings; edge-case reported one medium partial-failure finding. Independent refuter confirmed it with severity_adjustment none; tally outcome confirmed. Decide returned done with reasons single-round and load_bearing []. Reports cover all 16 files in the base-to-reviewed-tree diff. No heavy command ran during review/refutation.

## Gate Results

1. Red round 0 attempt 1: exit_code 3, all classifications timeout after 600000 ms. This is not assertion evidence. Original report preserved at verification/gates/red-0-1.json.
2. Red round 0 attempt 2: exit_code 3; eight accepted assertion failures, two fast-check wrapper errors classified panic. Original seeds 672091/672092 and shrunk empty-byte counterexamples at path 0:0 are preserved in verification/gates/red-0-2.json. The pre-lock harness correction exposes actual assertions with retained counterexample metadata; non-assertion errors still propagate. The bridge harness also reads the actual --question argument rather than --body.
3. Red round 0 attempt 3: exit_code 0, ten classifications assertion, failing_tests [], problems []; verification/gates/red-0-3.json.
4. Green round 0 attempt 1: exit_code 0, failing_tests [], flaky_tests [], problems []; verification/gates/green-0-1.json. Tamper, build, typecheck, lint, full test suite, stability and coverage all passed. The full suite includes the five executable guards excluded from planned red IDs.
5. Changed-line coverage: covered 128, total 136, ratio 0.9412, threshold 0.8, status pass. Changed-branch coverage: covered 64, total 71, ratio 0.9014, threshold 0.75, status pass.
6. Stability: runs 3, planned tests 10, unreported 0, status pass. Mutation skipped, reason not configured (project advisory configuration).
7. Full format:check passed after the lint-only amendment. No source changes followed. All own heavy descendants were confirmed finished after green and the resource window released. No additional suite rerun was performed.

## Findings by Status

### OPEN

None.

### FIXED

None.

### REFUTED

None.

### ACCEPTED

f-15c8b005415f: status ACCEPTED, resolution kind deferred, by morozfir, decided_by human, level assisted, rule human.

Rationale: Developer explicitly approved deferral at CP-C; medium partial-failure can duplicate an already delivered reply after artifact restoration, documented as residual behavior. Green and review otherwise pass; checkpoint opt-in, legacy compatibility, filesystem race and unreadability review limitations acknowledged.

Follow-up: Create approval-binding delivery-receipt follow-up: persist replied=true and asker metadata before returning post-reply digest refusal; preserve refusal and suppress wake; deterministic tests mutate details after reply and during terminal wait, restore bytes, then assert exactly one total reply and wake-only recovery.

Durable trigger and failing regression expectations: `follow-ups.md`. The original finding evidence and pre-disposition recommendation are retained below.

f-15c8b005415f, medium, confidence 0.9, introduced, category partial-failure: Post-reply digest refusal loses the delivery receipt. Location integrations/specsmd/src/run/questions/bridge-orca.ts:415, wakeAsker. When details change or disappear after a successful reply but before either wake-time digest check, the exception skips receipt persistence. Once original bytes are restored, redelivery lacks replied/asker metadata and may repost the reply. Static tracing by the reviewer and independent refuter confirms the path; the proposed boundary-specific repro was not executed during the read-only round.

Recommendation: defer with follow-up to persist replied:true and the asking terminal whenever a post-reply artifact check refuses; prevent terminal wake, retain a failing command result, restore original bytes, and verify redelivery performs exactly one total reply then a wake-only recovery. Add a deterministic fixture that changes details after reply or during terminal wait, proves receipt persistence and no wake on refusal, and proves no duplicate reply after restoration. The finding is advisory in the gate, not load-bearing; current policy does not make a medium partial-failure eligible for the fix pass. No category or severity was changed to force eligibility.

### Pre-existing

None reported.

## Test Lock Epochs and Amendments

1. Epoch 1: initial lock, 680 files, runner names 497 and scan names 183, warnings []; CP-B recorded by coordinator recommendation.
2. Epoch 2: direct lint-only amendment, amendment true, 680 files, same name sources, warnings []; conflict c-48174a26dc7f, approved_by recommendation. Original red history and lock evidence remain preserved. Green verified the amended lock without tamper.

## Residual Risks

1. Checkpoint binding is opt-in through paired --artifact and --expected-digest retained at presentation. Legacy calls and records without digests remain valid and have no stale-content protection. This bolt implements the artifact alternative, not tree hashing. Both docs state that boundary.
2. New questions with --details bind exact bytes automatically; legacy digest-free details intentionally preserve old semantics. Malformed explicit binding is refused, not treated as absence.
3. Digest comparison provides integrity relative to the retained presentation, not authentication against a writer who can replace the whole record. Explicit artifact paths are file references, not a new workspace jail.
4. Filesystem changes after the final comparison remain possible; no atomic filesystem lock is claimed. Delivery-time refusal can leave an answered record before delivery. The confirmed receipt-loss subcase was deferred by human decision; its concrete follow-up is preserved in follow-ups.md.
5. Permission-based unreadability was not independently simulated; privileged execution can invalidate chmod fixtures. Missing/nonregular paths and no-content diagnostics execute in tests; unreadability remains a manual code-review obligation. The reader opens nonblocking, checks the descriptor is regular, hashes exact bytes and closes it; IO errors map to subject-naming errors without file contents.
6. Native roles used the frozen gpt-6.1-sol assignment with client_effort null. No precise effort or usage evidence is invented. No enforced worker profile or marker is claimed.

## Manual Criteria

1. checkpoint-digest#AC-3: classified manual for red because existing behavior already passes. The unchanged executable legacy state/checkpoint guard ran in the passing full green suite. Functional review retains needs_human_verification; Acknowledged by morozfir at CP-C on 2026-11-07T20:21:34Z.
2. question-artifact-digest#AC-3: same red classification; unchanged executable no-details/digest-free details answer guard ran in full green. Functional review retains needs_human_verification; Acknowledged by morozfir at CP-C on 2026-11-07T20:21:34Z.
3. Permission-based unreadability and the documented opt-in/legacy/race boundaries were acknowledged by morozfir at CP-C; no unexecuted permission test is claimed.

## CP-C Options Presented

1 - **Approve after disposition**: coordinator/human records the advisory disposition and acknowledges the manual criteria/limits, then records report checkpoint with approved_by. Only after that may the worker run complete-check, the brief's absolute bolt-complete.cjs command and the final stage complete commit. Report stage completion must have its actual timestamp and artifact reference before the completion script.
2 - **Defer (recommended)**: coordinator/human uses aidlc-gate finding accept for f-15c8b005415f, kind deferred, rationale and the concrete follow-up above; then approves the report. Complete-check must still pass.
3 - **Accept advisory**: coordinator/human records kind accepted with an explicit rationale, then approves the report; the receipt-loss behavior remains documented.
4 - **Request further work**: route a policy/scope change to the coordinator/human. The current finding is not a confirmed high/critical security finding or load-bearing ac-not-met finding, so no eligible fix pass is selected and no extra review round is proposed.

## CP-C Result

The developer explicitly selected deferral and approval. The coordinator recorded human finding disposition at 2026-11-07T20:21:33Z and the report checkpoint at 20:21:34Z with approved_by morozfir. Manual legacy criteria, opt-in checkpoint behavior, unreadability code-review and final-comparison race limits were acknowledged as presented. No fix pass, additional review round or heavy suite was run. All findings now have dispositions; completion checks follow this approved report.
