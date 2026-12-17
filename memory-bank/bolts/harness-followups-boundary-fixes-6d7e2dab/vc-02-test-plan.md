---
stage: test
bolt: harness-followups-boundary-fixes-6d7e2dab
---

# Test Plan

## Summary

Four additive files, nine tests, four bounded seeded properties, no stubs or production changes. Existing matrices and assertions remain unchanged. All execution is hermetic: temporary Git repositories and fake process boundaries; outside sentinels are fixture data, never real credentials.

## Traceability

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "literal-path-and-reconciliation-boundaries#AC-1":
    tests:
      - 'integrations/specsmd/src/git/commands/finish-boundary-properties.test.ts::finish literal boundary properties > refuses leading whitespace alias before suite execution'
      - 'integrations/specsmd/src/git/commands/finish-boundary-properties.test.ts::finish literal boundary properties > preserves generated NUL record pathname characters in public refusal'
  "literal-path-and-reconciliation-boundaries#AC-2":
    tests:
      - 'integrations/specsmd/src/run/launch-boundary-properties.test.ts::launch reconciliation boundary properties > refuses record symlink without disclosing outside sentinel'
      - 'integrations/specsmd/src/run/launch-boundary-properties.test.ts::launch reconciliation boundary properties > never discloses generated untrusted record or symlink metadata'
      - 'integrations/specsmd/src/run/launch-boundary-properties.test.ts::launch genuine reconciliation metadata > retains bounded title and worktree guidance on retry without arbitrary output fields'
  "literal-path-and-reconciliation-boundaries#AC-3":
    manual: "CP-C reviews the automated initially-passing generated recovery and tracked-content guard evidence below. Existing behavior passes; listing these tests as red requirements would fabricate a failure. Both properties execute normally and remain regression guards."
properties:
  - ref: "literal-path-and-reconciliation-boundaries#AC-1"
    test: 'integrations/specsmd/src/git/commands/finish-boundary-properties.test.ts::finish literal boundary properties > preserves generated NUL record pathname characters in public refusal'
  - ref: "literal-path-and-reconciliation-boundaries#AC-2"
    test: 'integrations/specsmd/src/run/launch-boundary-properties.test.ts::launch reconciliation boundary properties > never discloses generated untrusted record or symlink metadata'
extensions: {}
```

## Properties

- `literal-path-and-reconciliation-boundaries#AC-1`: Every NUL-delimited literal pathname retains its leading whitespace and interior characters before literal trust matching. Seed 60171; 15 samples; integer names 1..999999, leading space/double space/tab, interior plain/quote/double quote/newline/backslash characters. Committed trust is the valid literal directory prefix `cache/`; only the actual ignored pathname contains generated special characters. Public finish must refuse with the exact pathname, zero suite calls and no result.
  Test: `integrations/specsmd/src/git/commands/finish-boundary-properties.test.ts::finish literal boundary properties > preserves generated NUL record pathname characters in public refusal`.
- `literal-path-and-reconciliation-boundaries#AC-2`: Untrusted reconciliation files and symlink ancestors never disclose fixture data or create/dispatch a terminal. Seed 60172; 21 samples; direct/ancestor/chained symlinks, invalid/oversized/forged-metadata records and directory records, integer sentinel 1..999999. Output bound 16384 characters; a second invocation must refuse without dispatch.
  Test: `integrations/specsmd/src/run/launch-boundary-properties.test.ts::launch reconciliation boundary properties > never discloses generated untrusted record or symlink metadata`.
- `literal-path-and-reconciliation-boundaries#AC-3`: Tracked modifications never receive ignored-input trust exemptions. Seed 60173; 24 samples; generated paths and distinct contents, exact/prefix/collision/absent trust, ordinary/staged/skip-worktree/assume-unchanged index states. Public finish refuses, reports path, invokes no suite and writes no result.
  Test: `integrations/specsmd/src/git/commands/finish-boundary-properties.test.ts::finish literal boundary properties > refuses generated tracked content across trust and index states`.
- `literal-path-and-reconciliation-boundaries#AC-3`: Recovered cleanup requires exact passed evidence or a new passing suite for the exact tip; explicit skip stays skipped. Seed 60174; 24 samples; missing/passed/failed/skipped evidence, exact/stale commit, passing/failing execution, explicit skip and generated probe identity. Public results, branch/worktree retention, exact suite heads and persisted status/commit are asserted.
  Test: `integrations/specsmd/src/git/commands/integrate-boundary-properties.test.ts::integration evidence identity properties > requires exact passed evidence or a new exact pass before recovered cleanup`.

## Initial evidence

Selected tests were run with `npx vitest run` from integrations/specsmd; initial JSON report `/tmp/boundary-initial.json`, corrected recovery guard report `/tmp/boundary-recovery.json`.

- Public whitespace-alias repro fails an assertion: finish returns 0 instead of 3.
- Generated pathname property fails on seed 60171 sample 3: `[892746, "  ", "plain"]`; the original exact-file trust generator reproduced the literal boundary defect; see the pre-lock correctness correction below. No shrinking is enabled.
- Public reconciliation symlink repro fails an assertion: stdout includes the outside fixture sentinel.
- Generated reconciliation property fails on seed 60172 sample 1: ancestor-link, nonce 9; fixture sentinel appears in output. No shrinking is enabled.
- Tracked-content property passes all 24 samples against the baseline.
- Recovery property passes all 24 samples after correcting the test expectation that explicit skip must override an existing passing record. The earlier failure was an incorrect test expectation, not a claimed defect.
- Genuine ambiguous-create retry fails an assertion: the retry discloses the arbitrary stdout sentinel. It also asserts title/worktree/reconciliation guidance, one create only and a bounded diagnostic; selected report `/tmp/boundary-metadata.json`.
- Two additional non-NUL trimming/contextual Git-error compatibility tests are initially passing guards in `src/git/worktree/git-run-boundary.test.ts`; they are deliberately excluded from red requirements.

## Manual Criteria

AC-3 is automated. Its manual traceability classification requests CP-C review of truthful initially-passing property evidence because the current red gate requires every listed planned test to fail. Both exact property IDs and generator bounds are recorded above; no behavior is skipped and no gate/schema is changed.

The prepared-launch public interface derives the reconciliation path internally; it does not accept a caller-supplied arbitrary path. Direct, ancestor and chained outside-root symlinks cover the reachable outside-root boundary without adding an interface or modifying production. Existing genuine-record and no-blind-retry tests remain intact in launch-followups.test.ts. FIFO is not exercised against the baseline because its blocking read would produce a timeout rather than an accepted assertion repro; directory records cover a nonregular input without blocking.

## Extensions

None; these tests are authored before the initial lock. Historical findings and gate artifacts remain unchanged.

## Pre-lock procedural correction

Red attempt 1 (`verification/gates/red-0-1.json`) is preserved. Three direct repros were accepted as assertions; the two initially failing fast-check wrappers were classified as panic because `fc.assert` serialized only `Error: Property failed` without its underlying assertion.

Before lock, generated trust was corrected from the generated exact suffix to valid `cache/`. Backslash and newline remain generated pathname characters, but are never trust declarations: the committed policy correctly prohibits those characters. This keeps the literal pathname oracle and the direct exact-file alias repro unchanged.

All four properties now use `fc.check`; an unexpected underlying non-AssertionError is rethrown unchanged, while genuine assertion counterexamples produce a Vitest assertion with the original seed, counterexample and cause. No property assertion, generator bounds, gate, production policy or historical evidence changed.

Selected corrected run `/tmp/boundary-corrected-tests.json` reports five assertion failures and two passing regression guards. Each failed message begins `AssertionError`, matching the existing Vitest assertion classifier. Pathname seed 60171 still fails at sample 3 (`[892746, "  ", "plain"]`), now specifically because the refusal loses the leading pathname whitespace; reconciliation seed 60172 still fails on ancestor-link, nonce 9. Both passing guards retain all 24 samples. Typecheck, changed-file ESLint and Prettier pass after the correction.

## Pathname representation correction

The coordinator resolved conflict `c-9de2ece30be1` as `test-wrong` by recommendation before the amended lock. Epoch 1 and its counterexample `[6, "  ", "line\nbreak"]` remain historical evidence. The earlier generated property required literal control characters in human diagnostics, although the established output contract quotes control characters to keep diagnostics on one line.

Only that test's representation expectation is amended: invoke the public finish command with `--json`, assert the original pathname including leading whitespace and control characters in structured `result.files`, then assert the safe quoted pathname in stderr for generated tab/newline cases (literal text for the other cases). No renderer is imported. The seed, sample count, pathname generator, refusal code, zero suite calls and absent result oracle remain unchanged. No production renderer or source is changed by this correction.

Selected verification report: `/tmp/boundary-path-representation-fixed.json`. The pathname property exercises all 15 samples, and the existing tracked-content property retains its 24 samples. All three selected tests pass. Typecheck, changed-file ESLint, Prettier and `git diff --check` pass for this amendment; the orchestrator owns the next lock and gate actions.
