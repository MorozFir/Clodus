---
stage: test
bolt: harness-followups-hardening-6d7e2dab
created: 2026-11-07
---

# Verification Test Plan

## Summary

Six new test files contain 56 tests: 45 initial behavioral assertion failures and 11 initially passing regression guards. One bounded property test covers literal shell paths. No stubs, implementation changes, existing assertion changes or threshold changes. Only authored tests were executed. Typecheck, selected-file lint and formatting checks are recorded below.

## Observable boundaries

- Integration: interrupted merge evidence states; exact-commit suite execution before cleanup; tracked dispatch changes at root and nested paths across normal, continue and recovery. Add/delete/rename, invalid and unreadable symlink definitions fail closed. Real make/npm replacements demonstrate dispatch bypass before the fix. Metadata-only package edits remain permitted.
- Finish: ignored content, index flags and staged-only changes refuse before suite execution or result publication; genuine clean content still succeeds.
- Records: concurrent add/add creation uses the repository union attribute and preserves both lines.
- Configuration: committed list/read/parse failures retain path, operation, commit and primary diagnostics; schema-validation context currently fails. Historical EACCES/EBUSY evidence remains in the prerequisite evidence artifact. Temporary extraction and its cleanup boundary no longer exist; no historical finding is declared gate-FIXED.
- Completion: gate hints from both topic and separate bolt worktree use the coordinator root; template guidance agrees with the permitted command. Literal shell paths include spaces, quotes, substitutions and separators, with a seeded bounded generator.
- Launch: public launch preserves command diagnostics without timeout classification; timeout, unsatisfied and ready outcomes remain guards. Unusable creation handles retain reconciliation evidence and a repeated public launch cannot create a second terminal blindly.

## Traceability

Only initially failing tests are in executable gate traceability. Entirely passing AC-4 and AC-5 use manual classification for checkpoint review; their executable regression guards remain in the locked test scope.

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "deferred-harness-findings#AC-1":
    tests:
      - "integrations/specsmd/src/git/commands/integrate-followups.test.ts::integration followup recovery > retains interrupted integration with missing evidence when suite fails"
      - "integrations/specsmd/src/git/commands/integrate-followups.test.ts::integration followup recovery > retains interrupted integration with failed evidence when suite fails"
      - "integrations/specsmd/src/git/commands/integrate-followups.test.ts::integration followup recovery > retains interrupted integration with skipped evidence when suite fails"
      - "integrations/specsmd/src/git/commands/integrate-followups.test.ts::integration followup recovery > retains interrupted integration with mismatched evidence when suite fails"
      - "integrations/specsmd/src/git/commands/integrate-followups.test.ts::integration followup recovery > cleans recovered integration only after a passing exact commit suite"
  "deferred-harness-findings#AC-2":
    tests:
      - "integrations/specsmd/src/git/commands/integrate-followups.test.ts::integration dispatch definition boundary > normal refuses changed Makefile before suite execution"
      - "integrations/specsmd/src/git/commands/integrate-followups.test.ts::integration dispatch definition boundary > normal refuses changed nested/makefile before suite execution"
      - "integrations/specsmd/src/git/commands/integrate-followups.test.ts::integration dispatch definition boundary > normal refuses changed nested/deep/GNUmakefile before suite execution"
      - "integrations/specsmd/src/git/commands/integrate-followups.test.ts::integration dispatch definition boundary > normal refuses changed package.json before suite execution"
      - "integrations/specsmd/src/git/commands/integrate-followups.test.ts::integration dispatch definition boundary > normal refuses changed nested/package.json before suite execution"
      - "integrations/specsmd/src/git/commands/integrate-followups.test.ts::integration dispatch definition boundary > continue refuses changed Makefile before suite execution"
      - "integrations/specsmd/src/git/commands/integrate-followups.test.ts::integration dispatch definition boundary > continue refuses changed nested/makefile before suite execution"
      - "integrations/specsmd/src/git/commands/integrate-followups.test.ts::integration dispatch definition boundary > continue refuses changed nested/deep/GNUmakefile before suite execution"
      - "integrations/specsmd/src/git/commands/integrate-followups.test.ts::integration dispatch definition boundary > continue refuses changed package.json before suite execution"
      - "integrations/specsmd/src/git/commands/integrate-followups.test.ts::integration dispatch definition boundary > continue refuses changed nested/package.json before suite execution"
      - "integrations/specsmd/src/git/commands/integrate-followups.test.ts::integration dispatch definition boundary > recovery refuses changed Makefile before suite execution"
      - "integrations/specsmd/src/git/commands/integrate-followups.test.ts::integration dispatch definition boundary > recovery refuses changed nested/makefile before suite execution"
      - "integrations/specsmd/src/git/commands/integrate-followups.test.ts::integration dispatch definition boundary > recovery refuses changed nested/deep/GNUmakefile before suite execution"
      - "integrations/specsmd/src/git/commands/integrate-followups.test.ts::integration dispatch definition boundary > recovery refuses changed package.json before suite execution"
      - "integrations/specsmd/src/git/commands/integrate-followups.test.ts::integration dispatch definition boundary > recovery refuses changed nested/package.json before suite execution"
      - "integrations/specsmd/src/git/commands/integrate-followups.test.ts::integration dispatch definition boundary > refuses add dispatch definitions before execution"
      - "integrations/specsmd/src/git/commands/integrate-followups.test.ts::integration dispatch definition boundary > refuses delete dispatch definitions before execution"
      - "integrations/specsmd/src/git/commands/integrate-followups.test.ts::integration dispatch definition boundary > refuses rename dispatch definitions before execution"
      - "integrations/specsmd/src/git/commands/integrate-followups.test.ts::integration dispatch definition boundary > refuses invalid dispatch definitions before execution"
      - "integrations/specsmd/src/git/commands/integrate-followups.test.ts::integration dispatch definition boundary > refuses unreadable package script definition before suite execution"
      - "integrations/specsmd/src/git/commands/integrate-followups.test.ts::integration dispatch definition boundary > blocks adversarial make dispatch replacement"
      - "integrations/specsmd/src/git/commands/integrate-followups.test.ts::integration dispatch definition boundary > blocks adversarial npm dispatch replacement"
  "deferred-harness-findings#AC-3":
    tests:
      - "integrations/specsmd/src/git/commands/finish-followups.test.ts::finish committed content boundary > refuses ignored content without running or recording suite"
      - "integrations/specsmd/src/git/commands/finish-followups.test.ts::finish committed content boundary > refuses skip-worktree content without running or recording suite"
      - "integrations/specsmd/src/git/commands/finish-followups.test.ts::finish committed content boundary > refuses assume-unchanged content without running or recording suite"
  "deferred-harness-findings#AC-4":
    manual: "Concurrent add/add records already merge under the shipped union attribute; regression guard passes initially. Review its exact ID and selected-run evidence at CP-B and retain it through green/CP-C."
  "deferred-harness-findings#AC-5":
    manual: "Staged-only changes already refuse before suite execution and result publication; regression guard passes initially. Review its exact ID and selected-run evidence at CP-B and retain it through green/CP-C."
  "deferred-harness-findings#AC-6":
    tests:
      - "integrations/specsmd/src/git/suite/topic-suite-followups.test.ts::committed suite failure context > retains validation path commit and primary problem"
  "deferred-harness-findings#AC-7":
    tests:
      - "integrations/specsmd/src/run/profile-followups.test.ts::completion template guidance > uses the permitted coordinator completion command instead of a relative script"
      - "integrations/specsmd/src/gate/loop/commands-output-followups.test.ts::complete check completion hint > returns the permitted coordinator command from topic"
      - "integrations/specsmd/src/gate/loop/commands-output-followups.test.ts::complete check completion hint > returns the permitted coordinator command from bolt-worktree"
  "deferred-harness-findings#AC-8":
    tests:
      - "integrations/specsmd/src/run/profile-followups.test.ts::completion command literal paths > executes literal coordinator path topic with spaces with matching permission"
      - "integrations/specsmd/src/run/profile-followups.test.ts::completion command literal paths > executes literal coordinator path topic'quoted with matching permission"
      - "integrations/specsmd/src/run/profile-followups.test.ts::completion command literal paths > executes literal coordinator path topic$(printf injected) with matching permission"
      - "integrations/specsmd/src/run/profile-followups.test.ts::completion command literal paths > executes literal coordinator path topic;printf injected with matching permission"
      - "integrations/specsmd/src/run/profile-followups.test.ts::completion command literal paths > executes literal coordinator path topic\"quoted with matching permission"
      - "integrations/specsmd/src/run/profile-followups.test.ts::completion command literal paths > property keeps generated shell metacharacters literal"
  "deferred-harness-findings#AC-9":
    tests:
      - "integrations/specsmd/src/run/launch-followups.test.ts::launch readiness failure classification > preserves command-error diagnostics without timeout classification or dispatch"
      - "integrations/specsmd/src/run/launch-followups.test.ts::launch readiness failure classification > preserves process-error diagnostics without timeout classification or dispatch"
  "deferred-harness-findings#AC-10":
    tests:
      - "integrations/specsmd/src/run/launch-followups.test.ts::launch created terminal reconciliation > reports handle-null creation evidence and blocks blind retry"
      - "integrations/specsmd/src/run/launch-followups.test.ts::launch created terminal reconciliation > reports handle-empty creation evidence and blocks blind retry"
      - "integrations/specsmd/src/run/launch-followups.test.ts::launch created terminal reconciliation > reports handle-dash creation evidence and blocks blind retry"
properties:
  - ref: "deferred-harness-findings#AC-8"
    test: "integrations/specsmd/src/run/profile-followups.test.ts::completion command literal paths > property keeps generated shell metacharacters literal"
extensions: {}
```

## Initially passing regression guards

- AC-9: `integrations/specsmd/src/run/launch-followups.test.ts::launch readiness failure classification > refuses timeout readiness without dispatch`
- AC-9: `integrations/specsmd/src/run/launch-followups.test.ts::launch readiness failure classification > refuses unsatisfied readiness without dispatch`
- AC-9: `integrations/specsmd/src/run/launch-followups.test.ts::launch readiness failure classification > dispatches exactly once after usable handle and satisfied wait`
- AC-8: `integrations/specsmd/src/run/profile-followups.test.ts::completion command literal paths > preserves plain path compatibility`
- AC-6: `integrations/specsmd/src/git/suite/topic-suite-followups.test.ts::committed suite failure context > preserves list operation path commit and EACCES diagnostic`
- AC-6: `integrations/specsmd/src/git/suite/topic-suite-followups.test.ts::committed suite failure context > preserves read operation path commit and EACCES diagnostic`
- AC-6: `integrations/specsmd/src/git/suite/topic-suite-followups.test.ts::committed suite failure context > preserves primary parse error without temporary extraction cleanup`
- AC-5: `integrations/specsmd/src/git/commands/finish-followups.test.ts::finish committed content boundary > refuses staged-only content without running or recording suite`
- AC-3: `integrations/specsmd/src/git/commands/finish-followups.test.ts::finish committed content boundary > accepts genuinely clean committed content`
- AC-2: `integrations/specsmd/src/git/commands/integrate-followups.test.ts::integration dispatch definition boundary > permits package metadata changes when script definitions are unchanged`
- AC-4: `integrations/specsmd/src/git/commands/integrate-followups.test.ts::integration concurrent record creation > merges add add records without conflict or loss`

## Evidence and limitations

Final combined selected run: `/tmp/followups-final-tests.json` (56 tests, 45 assertion failures, 11 passing guards).

Initial combined selected run: `/tmp/followups-authored-tests.json` (55 tests, 44 failed, 11 passed). After adding the separate bolt-worktree completion case: `/tmp/followups-gate-final.json` (2 assertion failures). Final property serialization check: `/tmp/followups-profile-final.json` (7 assertion failures, 1 guard). All failures are ordinary assertion failures at observable outcomes, including the seeded property wrapper. Child command stderr in shell-path tests is evidence of the behavioral assertion failure, not a test import/build error.

The old readiness tests retain their timeout/unsatisfied expectations. Their explicit timeout fixture and generic empty nonzero wait fixture do not contradict the new explicit not_found/EACCES command-error cases; no existing oracle is changed.

The existing human-only explicit skip path is not invoked by this test-authoring session. Skipped historical recovery evidence is tested as data and never treated as a passing result. Broader transitive script integrity is outside the approved boundary. No missing interface or owned-path scope blocker was found.

## Verification

- `npx tsc --noEmit -p integrations/specsmd/tsconfig.json`: passed.
- Selected-file ESLint and Prettier: passed after correcting test-only lint issues.
- Coordinator runs red, lock and CP-B; no gate-owned files or commits were written by this role.

## Finding provenance

- `f-024b4af89810` -> AC-1 recovery evidence matrix and exact-commit execution.
- `f-840d38a116ef` -> AC-2 dispatch definition boundary and real make/npm bypass cases.
- `f-6e724cee72c1` -> AC-3 ignored, skip-worktree and assume-unchanged cases.
- `f-4efb410a1edf` -> AC-4 initially passing concurrent add/add regression guard.
- `f-b86911ba92df` -> AC-5 initially passing staged-only regression guard.
- `f-aaf531fd610b` -> AC-6 validation-context failure plus list/read/parse guards; retained historical evidence is unchanged.
- `f-b4ec9ea2973a` -> AC-7 complete-check hints from topic and bolt worktree.
- `f-21a0bf9dc40e` -> AC-7 completion template guidance.
- `f-798aef6c3aa0` -> AC-8 literal path cases and seeded property.
- `f-4695f352ccc7` -> AC-9 command/process error classification.
- `f-f2b17cc5172e` -> AC-10 public reconciliation diagnostics and refusal of blind retry.

Final launch-only rerun after adding the explicit returned-worktree evidence assertion: `/tmp/followups-launch-final.json` (5 assertion failures, 3 guards). Final typecheck, launch-file lint and six-file formatting check passed.

## Red attempt 1 representation correction

Coordinator red attempt 1 (`verification/gates/red-0-1.json`) returned exit 3: 44 failures were accepted as assertions; the process-error readiness assertion was classified as timeout because its assertion message printed the forbidden timeout regex. The test now asserts that the same regex predicate equals false. The observable oracle is unchanged: process errors must contain neither timeout phrase nor the 300000 ms timeout classification. No production or existing tests changed. The separate missing-criteria-reference formatting issue in vc-01 is handled by the coordinator.

Selected rerun `/tmp/followups-process-error-representation.json`: one ordinary `AssertionError: expected true to be false`, with no timeout phrase in the failure message. Selected-file Prettier and ESLint passed. No gates were run by this role.

## Gate red evidence

- Attempt 1: exit_code 3; missing machine-readable full criteria references in the plan and one assertion message classified as timeout. Original report is preserved as verification/gates/red-0-1.json. Only reference formatting and assertion serialization were corrected, without changing the oracle.
- Attempt 2: exit_code 0, phase locking, failing_tests [] and problems []; 45 accepted assertion failures. Report: verification/gates/red-0-2.json.
