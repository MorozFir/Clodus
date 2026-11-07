---
stage: report
bolt: harness-followups-boundary-fixes-6d7e2dab
created: 2026-11-07T18:00:39Z
---

# Verification Report - harness-followups

Source: `aidlc-gate report --bolt harness-followups-boundary-fixes-6d7e2dab --json`; detailed role evidence is in verification/round-1 and the generated review-findings.md.

## Summary

- Base commit: `87a1be07ee880ed633114c4bf7c77b3c5f5698bc`.
- Reviewed tree: `23047c59bf2852eec3fedb0ce390a192d710c957`.
- One review round; fix passes used 0 of 1; no extra rounds or budget changes.
- Last decision: `done`, reasons `[single-round]`; phase `reporting`.
- Findings: 0 OPEN, 0 FIXED, 0 REFUTED, 0 ACCEPTED. Open load-bearing, needs_decision and needs_disposition arrays are empty.
- Recommendation records: CP-A, CP-B and procedural conflict resolution test-wrong, all decided by coordinator with reason review after bolt end. CP-C approved by Egor Morozov at 2026-11-07T18:02:34Z; recorded by the coordinator after the developer answered yes.
- Commits: plan `76f13cc9`, test `e1cad62e`, implement `4b8697d8`, verify `9c86f348`.

## Resulting Behavior

Literal NUL-delimited ignored and committed path streams use raw Git stdout with shared contextual errors. Non-NUL gitText consumers retain trimming. Public finish refuses the leading-whitespace alias of a committed trusted ignored path before suite invocation or passing-result publication; generated control characters retain exact identity in structured result.files while human diagnostics keep existing safe escaping.

Prepared launch receives an explicit allowed root. Reconciliation reservation validates containment and observed ancestors, refuses symlink/nonregular/oversized records, reads through a no-follow nonblocking descriptor with file identity checks and bounded allocation, and validates metadata against schema/state/current command. Existing records always block retry. Arbitrary process stdout/stderr and file data are not echoed; genuine bounded printable titles and locally derived worktree guidance remain actionable. The exclusive record descriptor survives terminal creation, and ambiguous outcomes retain the record. No new dependency, trust exemption or dispatch policy was introduced.

## Gate Results

1. Red round 0 attempt 1: `exit_code 3`, `problems []`; three direct repros accepted as assertion, two fast-check Error wrappers classified panic. Original report remains verification/gates/red-0-1.json. Separate test-author corrected failure representation and a generated invalid trust declaration without changing the behavior oracle.
2. Red round 0 attempt 2: `exit_code 0`, `failing_tests []`, `problems []`; five accepted assertion failures. Report verification/gates/red-0-2.json. Seed/counterexample evidence remains in vc-02 and the gate reports.
3. Green round 0 attempt 1: `exit_code 0`, `failing_tests []`, `flaky_tests []`, `unreported_tests []`, `problems []` in command output. Tamper, build, typecheck, lint, full tests, stability and coverage passed. Report verification/gates/green-0-1.json.
4. Changed-line coverage: 167/175 = 0.9543, threshold 0.8. Changed-branch coverage: 48/63 = 0.7619, threshold 0.75. Uncovered files [].
5. Stability: 3 runs, 5 planned tests, unreported 0. Mutation skipped, reason not configured; advisory project policy unchanged.
6. Relevant regressions: 14 files, 125 passing tests, including all four generated properties and existing finite finish/trust/integration/recovery/continue/readiness matrices. Final launch rerun: 11/11. Functional review independently ran all nine new tests. Build/typecheck/lint/format:check passed before green; final pre-completion build/typecheck/lint/format:check each returned exit 0 after review, with source and locked tests unchanged.

## Generated Property Evidence

1. AC-1 pathname identity: seed 60171, 15 bounded samples. Leading whitespace plus quoted/control/backslash filenames; exact structured path, refusal, zero suite calls, no result publication. Initially failing counterexample retained; subsequent representation correction does not change generated inputs.
2. AC-2 reconciliation confidentiality: seed 60172, 21 samples. Direct/ancestor/chained outside links, invalid/oversized/forged metadata and directory records; no sentinel disclosure, bounded output, no create/dispatch and no blind retry. Outside sentinels are fixture data only.
3. AC-3 tracked content: seed 60173, 24 samples. Generated distinct content and paths, exact/prefix/collision/absent trust, tracked/staged/skip-worktree/assume-unchanged states; public refusal, path diagnostic, zero suite calls and no result.
4. AC-3 recovery identity: seed 60174, 24 samples. Missing/passed/failed/skipped evidence, exact/stale commit, fresh pass/fail and explicit fixture skip; public cleanup/retention, exact suite head and persisted commit/status. Explicit skip remains skipped. No real project skip was requested or performed.

The latter two properties genuinely passed before implementation. They execute in the normal suite and coverage command and have exact IDs/bounds in vc-02; they are not relabeled as red failures. Existing finite matrices remain unchanged. No historical finding, snapshot, verdict or usage record was rewritten.

## Review Round and Findings

Round 1: security ok, functional ok, edge-case ok; findings ingested 0, load-bearing open 0, decision done, reasons single-round. Ingest returned failed_roles []; triage-plan []; tally results []. No refuter was needed. No findings require acceptance, deferral or fix pass.

Functional verdicts: AC-1 compliant, AC-2 compliant, AC-3 needs_human_verification solely for the truthful initially-passing automated evidence classification described below. Security unknowns [], functional unknowns []; edge-case records the concurrency overlap question under residual risks.

## Test Lock Epochs and Amendments

1. Epoch 1: initial lock, 678 files, warnings [], CP-B by coordinator recommendation. Original red evidence preserved.
2. Epoch 2: amendment true, 678 files, warnings []; conflict `c-9de2ece30be1`, resolved test-wrong by coordinator recommendation. Only the listed generated pathname test changed: raw exact path is asserted in public JSON result.files and safe escaped text separately in stderr. Generators, seed, sample count, refusal/no-suite/no-result assertions remain unchanged. All other locked tests retain their original oracle. Green tamper check passed.

## Residual Risks

- Ancestor checks are path based; the implementation does not claim descriptor-anchored protection against a concurrent local process replacing an already checked directory before open/unlink. Edge-case review records this as a security-overlap unknown; no such mutation was exercised, and independent security review reported no findings. Static planted record/ancestor symlinks are refused.
- The unchanged bounded make/npm dispatch trust contract and explicit versioned literal trusted ignored policy remain the limits of suite evidence; no hermetic dependency/output identity claim is made.
- Full role reports and initially passing evidence remain available for CP-C review. No live vulnerable prepared launch or actual credential file was used.

## Manual Criteria

`literal-path-and-reconciliation-boundaries#AC-3`: reviewed and approved at CP-C: automated initially-passing tracked-content and recovery property evidence. The red gate requires every listed planned property to fail, so passing guards are explicitly traced in vc-02 prose rather than fabricated as red. Both tests are automated and executed; the manual item is review of evidence/classification, not an untested behavior. CP-C reviewed all three recommendation records and the residual concurrency question; developer approval explicitly includes the static symlink versus concurrent local replacement boundary.

## CP-C Options

1 - **Approve**: coordinator records report checkpoint with the human identity after reviewing manual evidence, recommendations and residual risks. Worker then runs supported complete-check, requires exit 0, invokes the absolute completion command from the brief, and commits stage complete.
2 - **Revise**: coordinator records report rejection with reason; revise the report or raise a specific requested scope change. There are no findings eligible for accept/defer/fix-pass in this round.

Completion command: `node /home/morozfir/orca/workspaces/Clodus/dev/.specsmd/aidlc/scripts/bolt-complete.cjs harness-followups-boundary-fixes-6d7e2dab`. The coordinator alone performs aidlc-run finish and integration; dependent work remains blocked until integration. The worker does not push, publish, integrate or record approved_by.

## Recorded CP-C Decision

Coordinator message msg_ac3a4cf4c8f8 confirms the developer answered yes to completion and integration with the stated residual boundary. The coordinator recorded report checkpoint under Egor Morozov at 2026-11-07T18:02:34Z. All four generated properties, AC-3 evidence classification, recommendation history, lock/tamper, coverage and zero findings were reviewed. Supported complete-check and completion follow; integration remains coordinator-only.
