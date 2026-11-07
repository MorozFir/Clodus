---
stage: report
bolt: harness-followups-hardening-6d7e2dab
created: 2026-11-07T16:42:33Z
---

# Verification Report - harness-followups

Source: `aidlc-gate report --bolt harness-followups-hardening-6d7e2dab --json`. Detailed findings and exact evidence are in the generated `review-findings.md` and role/verdict files.

## Summary

- Base commit: `cf5685f93784b70889c6d6e4a525281e843023a4`.
- Reviewed tree: `809dff937a22098f882dd7dbc9f8e9402cbfce17`.
- Phase: reporting; one review round, all three roles ok; last decision done, reason single-round.
- Fix passes used: 0 of 1; no additional review round.
- Findings: 0 OPEN, 0 FIXED, 0 REFUTED, 3 ACCEPTED; all three remain confirmed medium with resolution kind deferred. Open load-bearing, needs_decision and needs_disposition arrays are empty. CP-C was approved by Egor Morozov at 2026-11-07T16:48:35Z.
- Commits: plan 5036621e, tests 22009def, implementation ba0635b6, verification 493e35bf.

## Behavior and Scope

Recovery checks passing suite evidence for the exact resulting topic tip before cleanup. Make definitions and package script fields are compared with the pre-merge topic commit before execution on normal, continue and recovery paths. Changes to package metadata alone remain permitted; transitive programs and explicitly trusted local inputs are reviewed inputs, not a claim of hermetic execution. Explicit human skip records skipped evidence and never passing evidence; no real skip was requested or executed.

Finish checks committed tracked content independently of index visibility flags. The developer-approved AC-3 refinement permits only explicitly declared ignored untracked inputs from committed suite.trusted_ignored_paths. Matching is literal and segment based; tracked/staged/index-flag modifications never receive exemptions. Unsafe declarations and symlink escape refuse. The versioned project list names concrete dependency/output/local configuration/runtime paths, with no repository-wide prefix or glob. Original strict-refusal evidence is retained; the representative ordinary fixture subsequently finishes successfully with committed trust declarations, suite invocation and exact-tip passed evidence. Full commands and both outcomes are embedded in vc-03.

Completion guidance uses the absolute coordinator command shared with the permission profile, with shell literal quoting. Readiness distinguishes structured command/process errors from timeout responses including JSON on stderr. Persistent terminal reconciliation is explicitly enabled at the public runPreparedLaunch boundary; the generic builder does not write to synthetic profile paths. Actual EACCES mkdir '/work' evidence and the coordinator-approved remediation are preserved in vc-03.

## Gates and Additional Checks

1. Red round 0 attempt 1: exit_code 3. Plan references lacked machine-readable full IDs and one ordinary assertion message was classified as timeout. Both original failures remain in verification/gates/red-0-1.json; correction retained the oracle.
2. Red round 0 attempt 2: exit_code 0, phase locking, failing_tests [] and problems []; 45 accepted initial behavioral assertion failures. Report verification/gates/red-0-2.json.
3. Green round 0 attempt 1: exit_code 0, failing_tests [], flaky_tests [], unreported_tests [], problems absent/empty in command output. Tamper, build, typecheck, lint, full tests, stability and coverage passed. Report verification/gates/green-0-1.json.
4. Changed-line coverage: 383/398 = 0.9623, threshold 0.8. Changed-branch coverage: 119/137 = 0.8686, threshold 0.75. No uncovered files.
5. Stability: 3 reruns, 65 planned tests, unreported 0. Mutation skipped because not configured.
6. Full format:check passed after the final source change before green. Build/typecheck/lint passed both before green and in the green gate. Relevant regressions: 942/942; affected integration/suite checks after the final correction: 156/156.
7. Additional make check passed: Go vet, golangci-lint (0 issues), root race tests and separate bench/search race tests. aidlc-sync verify passed: pristine 66 files, all patches ok, drift 0. No vendored target was changed; completion type is an overlay.

## Review and Recorded CP-C Dispositions

The coordinator recorded all three findings as deferred to blocking harness-followups-boundary-fixes-6d7e2dab, story literal-path-and-reconciliation-boundaries, under explicit developer approval. Topic commit f18d8a12 records the follow-up; the coordinator verified an acyclic dependency graph and made all ten downstream planned bolts depend on this repair, which depends on the current bolt. No severity, category, confirmation or historical evidence was changed. The following recommendations are retained as the reviewed rationale and are now recorded deferrals.

One round has security, functional and edge-case status ok. Ingest exit 0, failed_roles []; three separate independent refuters confirmed the findings; tally exit 0. Decide exit 0, decision done, reasons [single-round], load_bearing [] and repro_required []. No finding is represented as fixed.

1. f-4da85bd9af98, medium, functional, missing-property-test: AC-1/AC-3 invariant clauses have finite example matrices but lack generated property tests. Main behavior is observed by existing assertions; no production failure is claimed. Recommendation: defer explicit generated evidence-identity and tracked/trust/index-state properties to follow-up verification work.
2. f-9d4f79c6bcb2, medium, edge-case, encoding-handling: gitText trims leading whitespace from the first NUL-delimited ignored pathname. With both ` cache/input.json` and trusted `cache/input.json`, the first untrusted name can be mistaken for the trusted name. Recommendation: defer to a blocking correctness follow-up that preserves raw NUL-delimited paths and adds an adversarial literal-path regression before dependent delivery.
3. f-a56b2662215e, medium, security, path-traversal: a planted terminal-reconciliation.json symlink can cause an outside readable file to be embedded in launch diagnostics after exclusive creation returns EEXIST. Recommendation: defer to a blocking security follow-up that reads evidence without following symlinks and tests external-path non-disclosure before further prepared launches.

The current fix-pass eligibility implementation accepts confirmed load-bearing ac-not-met findings or high/critical findings with confidence >=0.7. These three medium findings have other categories and no load-bearing flag; do not bypass that eligibility or change recorded severities/categories to force a pass. The coordinator recorded human dispositions and the explicit blocking follow-up route; no ineligible fix pass was used.

## Test Lock and Decision History

1. Epoch 1: 672 files, initial lock; CP-A and CP-B recorded by coordinator recommendation with reason review after bolt end.
2. Epoch 2: 674 files, amendment for c-9d72d42bb953, approved by Egor Morozov. Developer chose explicit versioned trusted ignored paths after a concrete ordinary-project SPEC_TEST_CONFLICT. The authoritative decision finish-trusted-ignored-paths.md is committed with the implementation. Forty-two additive tests include 20 initial assertion failures and 22 passing guards; the initial untrusted ignored refusal is unchanged.
3. Epoch 3: 674 files, amendment for c-9f4cb8bdfe44, coordinator recommendation. The stale exact schema oracle retained all 13 previous keys and added suite; three passing policy/schema cases were added. All prior 98 authored tests remained unchanged.

Both conflicts are resolved test-wrong; no open conflict. Recommendation records are CP-A, CP-B and the second conflict resolution. The first AC-3 conflict was resolved with explicit human approval. No gate resume, threshold change, upstream lock, extra round or fix pass was used. Locked test integrity passed the green tamper check.

## Manual Criteria

- deferred-harness-findings#AC-4 retains manual classification because the shipped union attribute already passed the real concurrent add/add guard before implementation. Exact test ID is in vc-02; both records merge without conflict or loss, and it remained in the locked green suite. The coordinator reviewed and approved this evidence at CP-C; the manual classification remains unchanged.
- deferred-harness-findings#AC-5 retains manual classification because staged-only refusal already passed before implementation. Its public guard verifies refusal, no suite call and no result publication; it remained in the locked green suite. The coordinator reviewed and approved this evidence at CP-C; the manual classification remains unchanged.

## Historical Evidence and Execution

The prerequisite reviews were not repeated. Historical f-aaf531fd610b EACCES/EBUSY evidence is unchanged; current validation/read/parse boundary tests cover the equivalent remaining boundary after temporary extraction removal, without relabeling that unselected historical finding gate-FIXED. Earlier assignments and usage data remain unchanged. This bolt uses its frozen Codex assignment, separate native role contexts and no invented native effort/usage; execution-contexts.md records scope and provenance. No enforced profile or inherited worker marker is claimed.

## CP-C Decision and Completion Route

1 - **Approved**: the developer approved all three deferrals and the current report; the coordinator recorded dispositions and checkpoint report under Egor Morozov. The manual AC-4/5 evidence and recommendation history were reviewed.
2 - **Blocking follow-up**: harness-followups-boundary-fixes-6d7e2dab covers literal NUL paths, reconciliation symlink non-disclosure and bounded AC-1/AC-3 properties. All ten planned downstream bolts depend on it. The vulnerable prepared two-step launch path is not used; the coordinator will launch the repair through one-step Codex after integrating this bolt.
3 - **Complete**: run supported complete-check, require exit 0, run the absolute coordinator completion script from the brief, and commit stage complete. The resulting bolt status and completion commit are authoritative.

The coordinator alone ends and integrates the run with aidlc-run finish; this worker does not run it. No skip, new review round or classification change was authorized or performed.
