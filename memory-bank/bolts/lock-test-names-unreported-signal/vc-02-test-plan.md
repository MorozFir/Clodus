---
stage: test
bolt: lock-test-names-unreported-signal
created: 2026-10-11T14:00:00Z
---

# Test Plan - lock-test-names

## Summary

15 tests in 5 new test files, 1 property test, no manual criteria. `green-unreported.test.ts` drives the green gate
with fake test commands (a sequence tool that returns a different report per rerun) and a lock whose entry carries
`names_source`; `gate-report-unreported.test.ts` checks the JSON schema and the writer; `lock-carried.test.ts` covers the
additive check for the carried findings with a fixture list command; `test-scan-each-suite.test.ts` covers the static
scan of `.each` suites; `lock-command-warnings.test.ts` drives `aidlc-gate lock` through the loop project fixture with a
list command that fails with a multi-line output. The stub change is limited to `types.ts` (`UnreportedTest`,
`GateReport.unreported_tests`).

## Tests

- `integrations/specsmd/src/gate/tests/green-unreported.test.ts` - unreported, flaky and no-report classification of the stability step - unreported-locked-tests-signal AC-1, AC-2, AC-3, EC-1
- `integrations/specsmd/src/gate/tests/gate-report-unreported.test.ts` - schema and writer - unreported-locked-tests-signal AC-4
- `integrations/specsmd/src/gate/tests/lock-carried.test.ts` - runner to scan refusal, runner-omitted names, deleted tests - carried-f-4a06f5de2467, carried-f-e4234643ed2a
- `integrations/specsmd/src/gate/tests/test-scan-each-suite.test.ts` - non-literal `.each` suite titles - carried-f-295197454861
- `integrations/specsmd/src/gate/loop/lock-command-warnings.test.ts` - single-line warnings - carried-f-b2ff9320ab87
- `integrations/specsmd/testdata/lock-test-names/fail-multiline.mjs` - fixture list command that fails with a multi-line output

## Stubs

- `integrations/specsmd/src/gate/tests/types.ts` - `UnreportedTest` interface and optional `GateReport.unreported_tests` (types only)

## Traceability

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "unreported-locked-tests-signal#AC-1":
    tests:
      - "integrations/specsmd/src/gate/tests/green-unreported.test.ts::green stability unreported tests > an id absent from every rerun is unreported with reason and names_source, not flaky"
      - "integrations/specsmd/src/gate/tests/green-unreported.test.ts::green stability unreported tests > an id omitted by every produced report stays unreported when another rerun has no report"
      - "integrations/specsmd/src/gate/tests/green-unreported-edge.test.ts::green stability skipped locked tests > a locked id reported as skipped in every rerun is not listed as unreported"
  "unreported-locked-tests-signal#AC-2":
    tests:
      - "integrations/specsmd/src/gate/tests/green-unreported.test.ts::green stability unreported tests > stability fails with a problem naming the ids and the re-lock/amend hint"
      - "integrations/specsmd/src/gate/tests/green-unreported-edge.test.ts::green stability problem text > an unreported id with a line break gives a single-line problem that still names it"
  "unreported-locked-tests-signal#AC-3":
    tests:
      - "integrations/specsmd/src/gate/tests/green-unreported.test.ts::green stability unreported tests > a test failing in one of three reruns is flaky, not unreported"
  "unreported-locked-tests-signal#AC-4":
    tests:
      - "integrations/specsmd/src/gate/tests/gate-report-unreported.test.ts::gate report unreported_tests > the JSON schema and the writer accept unreported_tests and reports without it; reject a wrong reason"
  "unreported-locked-tests-signal#EC-1":
    tests:
      - "integrations/specsmd/src/gate/tests/green-unreported.test.ts::green stability unreported tests > reruns without a report make all ids flaky and record a problem"
  "carried-f-4a06f5de2467#AC-1":
    tests:
      - "integrations/specsmd/src/gate/tests/lock-carried.test.ts::additive check of a runner to scan transition > runner to scan on a changed file is refused; covered by an amendment it is accepted; unchanged file only warns"
  "carried-f-e4234643ed2a#AC-1":
    tests:
      - "integrations/specsmd/src/gate/tests/lock-carried.test.ts::additive check of runner names on a changed file > a runner-omitted name still present in the scan is not removed"
      - "integrations/specsmd/src/gate/tests/lock-carried-conditional.test.ts::additive check of conditionally skipped runner names > a runner-omitted it.skipIf name is not removed"
      - "integrations/specsmd/src/gate/tests/lock-carried-conditional.test.ts::additive check of conditionally skipped runner names > a runner-omitted test.runIf name is not removed"
      - "integrations/specsmd/src/gate/tests/lock-carried-conditional.test.ts::additive check of conditionally skipped runner names > a runner-omitted name inside describe.skipIf is not removed"
      - "integrations/specsmd/src/gate/tests/test-scan-conditional-each.test.ts::static scan of conditional skip calls > records titles of it.skipIf, test.runIf and tests inside describe.skipIf"
  "carried-f-e4234643ed2a#AC-2":
    tests:
      - "integrations/specsmd/src/gate/tests/lock-carried.test.ts::additive check of runner names on a changed file > a deleted runner-listed test is still a violation"
  "carried-f-e4234643ed2a#AC-3":
    tests:
      - "integrations/specsmd/src/gate/tests/lock-carried-conditional.test.ts::additive check of runner names moved into dead code > a runner-omitted name whose plain call stays in an uncalled function is removed"
  "carried-f-295197454861#AC-1":
    tests:
      - "integrations/specsmd/src/gate/tests/test-scan-each-suite.test.ts::static scan of each-suites with a non-literal title > describe.each and suite.each with a non-literal title keep the level as written"
      - "integrations/specsmd/src/gate/tests/test-scan-each-suite.test.ts::static scan of each-suites with a non-literal title > takes the title expression up to the first top-level comma and keeps outer levels"
      - "integrations/specsmd/src/gate/tests/test-scan-each-suite.test.ts::static scan of each-suites with a non-literal title > counts a nested each-test with a placeholder title once and keeps the non-literal level"
      - "integrations/specsmd/src/gate/tests/test-scan-conditional-each.test.ts::static scan of each-suite callback bounds > a referenced callback does not borrow the body of a later describe"
      - "integrations/specsmd/src/gate/tests/test-scan-conditional-each.test.ts::static scan of each-suite title normalisation > drops comments and collapses whitespace runs of a multi-line title expression"
  "carried-f-b2ff9320ab87#AC-1":
    tests:
      - "integrations/specsmd/src/gate/loop/lock-command-warnings.test.ts::lock command warnings > a multi-line list failure prints one warning line per warning"
      - "integrations/specsmd/src/gate/loop/lock-command-control-chars.test.ts::lock command warnings with control characters > a list failure with terminal control characters prints warnings without them"
properties:
  - { ref: "unreported-locked-tests-signal#AC-1", test: "integrations/specsmd/src/gate/tests/green-unreported.test.ts::green stability classification properties > lists an id in at most one of unreported and flaky, unreported exactly when every report omits it" }
extensions:
  "f-4be7d4ca751d": { tests: ["integrations/specsmd/src/gate/tests/lock-carried-conditional.test.ts::additive check of conditionally skipped runner names > a runner-omitted it.skipIf name is not removed", "integrations/specsmd/src/gate/tests/lock-carried-conditional.test.ts::additive check of conditionally skipped runner names > a runner-omitted test.runIf name is not removed", "integrations/specsmd/src/gate/tests/lock-carried-conditional.test.ts::additive check of conditionally skipped runner names > a runner-omitted name inside describe.skipIf is not removed", "integrations/specsmd/src/gate/tests/test-scan-conditional-each.test.ts::static scan of conditional skip calls > records titles of it.skipIf, test.runIf and tests inside describe.skipIf"], epoch: 2 }
  "f-acb392c9069d": { tests: ["integrations/specsmd/src/gate/tests/lock-carried-conditional.test.ts::additive check of conditionally skipped runner names > a runner-omitted it.skipIf name is not removed", "integrations/specsmd/src/gate/tests/lock-carried-conditional.test.ts::additive check of conditionally skipped runner names > a runner-omitted test.runIf name is not removed", "integrations/specsmd/src/gate/tests/lock-carried-conditional.test.ts::additive check of conditionally skipped runner names > a runner-omitted name inside describe.skipIf is not removed", "integrations/specsmd/src/gate/tests/test-scan-conditional-each.test.ts::static scan of conditional skip calls > records titles of it.skipIf, test.runIf and tests inside describe.skipIf"], epoch: 2 }
  "f-894b09797380": { tests: ["integrations/specsmd/src/gate/tests/lock-carried-conditional.test.ts::additive check of runner names moved into dead code > a runner-omitted name whose plain call stays in an uncalled function is removed"], epoch: 2 }
  "f-5b04e9cf04e8": { tests: ["integrations/specsmd/src/gate/tests/green-unreported-edge.test.ts::green stability skipped locked tests > a locked id reported as skipped in every rerun is not listed as unreported"], epoch: 2 }
  "f-730feadafd4a": { tests: ["integrations/specsmd/src/gate/tests/test-scan-conditional-each.test.ts::static scan of each-suite callback bounds > a referenced callback does not borrow the body of a later describe"], epoch: 2 }
  "f-7f6001277672": { tests: ["integrations/specsmd/src/gate/tests/test-scan-conditional-each.test.ts::static scan of each-suite title normalisation > drops comments and collapses whitespace runs of a multi-line title expression"], epoch: 2 }
  "f-1ff5c5ba34e6": { tests: ["integrations/specsmd/src/gate/tests/green-unreported-edge.test.ts::green stability problem text > an unreported id with a line break gives a single-line problem that still names it"], epoch: 2 }
  "f-3f4f0914f0d2": { tests: ["integrations/specsmd/src/gate/loop/lock-command-control-chars.test.ts::lock command warnings with control characters > a list failure with terminal control characters prints warnings without them"], epoch: 2 }
```

## Properties

- `unreported-locked-tests-signal#AC-1`: for any assignment of rerun outcomes (passed, failed, missing) of two locked ids over three reruns that each produce a report, an id is in `unreported_tests` exactly when every report omits it, in `flaky_tests` when it is not unreported and some report has it other than passed, and never in both - `integrations/specsmd/src/gate/tests/green-unreported.test.ts::green stability classification properties > lists an id in at most one of unreported and flaky, unreported exactly when every report omits it`; generator: three runs of a pair of outcomes, 8 runs

## Manual Criteria

None.

## Extensions

- `f-4be7d4ca751d` (epoch 2): scan fallback misses skipIf/runIf tests - `integrations/specsmd/src/gate/tests/lock-carried-conditional.test.ts::additive check of conditionally skipped runner names > a runner-omitted it.skipIf name is not removed`, `integrations/specsmd/src/gate/tests/lock-carried-conditional.test.ts::additive check of conditionally skipped runner names > a runner-omitted test.runIf name is not removed`, `integrations/specsmd/src/gate/tests/lock-carried-conditional.test.ts::additive check of conditionally skipped runner names > a runner-omitted name inside describe.skipIf is not removed`, `integrations/specsmd/src/gate/tests/test-scan-conditional-each.test.ts::static scan of conditional skip calls > records titles of it.skipIf, test.runIf and tests inside describe.skipIf`
- `f-acb392c9069d` (epoch 2): skip-aware removal check never applies to skipIf/runIf tests - `integrations/specsmd/src/gate/tests/lock-carried-conditional.test.ts::additive check of conditionally skipped runner names > a runner-omitted it.skipIf name is not removed`, `integrations/specsmd/src/gate/tests/lock-carried-conditional.test.ts::additive check of conditionally skipped runner names > a runner-omitted test.runIf name is not removed`, `integrations/specsmd/src/gate/tests/lock-carried-conditional.test.ts::additive check of conditionally skipped runner names > a runner-omitted name inside describe.skipIf is not removed`, `integrations/specsmd/src/gate/tests/test-scan-conditional-each.test.ts::static scan of conditional skip calls > records titles of it.skipIf, test.runIf and tests inside describe.skipIf`
- `f-894b09797380` (epoch 2): locked test moved into dead code escapes the removal check - `integrations/specsmd/src/gate/tests/lock-carried-conditional.test.ts::additive check of runner names moved into dead code > a runner-omitted name whose plain call stays in an uncalled function is removed`
- `f-2962a53c96cf`: REFUTED in round 1 (not an extension); its case is covered by the `f-894b09797380` test above
- `f-5b04e9cf04e8` (epoch 2): skipped locked test reported as not-in-report - `integrations/specsmd/src/gate/tests/green-unreported-edge.test.ts::green stability skipped locked tests > a locked id reported as skipped in every rerun is not listed as unreported`
- `f-730feadafd4a` (epoch 2): each-suite without inline callback borrows a later block - `integrations/specsmd/src/gate/tests/test-scan-conditional-each.test.ts::static scan of each-suite callback bounds > a referenced callback does not borrow the body of a later describe`
- `f-7f6001277672` (epoch 2): non-literal each-suite name keeps comments and line breaks - `integrations/specsmd/src/gate/tests/test-scan-conditional-each.test.ts::static scan of each-suite title normalisation > drops comments and collapses whitespace runs of a multi-line title expression`
- `f-1ff5c5ba34e6` (epoch 2): unreported-tests problem copies raw test ids into a CLI line - `integrations/specsmd/src/gate/tests/green-unreported-edge.test.ts::green stability problem text > an unreported id with a line break gives a single-line problem that still names it`
- `f-3f4f0914f0d2` (epoch 2): oneLine keeps terminal control sequences of the output tail - `integrations/specsmd/src/gate/loop/lock-command-control-chars.test.ts::lock command warnings with control characters > a list failure with terminal control characters prints warnings without them`

## Amendments

- Conflict `c-c0530f5d8fec` (resolved test-wrong, approved by Egor Morozov): in `integrations/specsmd/src/gate/tests/lock-carried.test.ts`, describe "additive check of runner names on a changed file", the fixture call `it("skipped one", ...)` became `it.skipIf(true)("skipped one", ...)` in both tests, with comments updated (conditionally skipped). Test titles and assertions are unchanged; criteria `carried-f-e4234643ed2a#AC-1` (refined) and `#AC-3` (added) per the plan.
