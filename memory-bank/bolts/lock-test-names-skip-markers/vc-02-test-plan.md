---
stage: test
bolt: lock-test-names-skip-markers
created: 2026-10-11T15:00:00Z
---

# Test Plan - lock-test-names

## Summary

13 planned tests in 2 new test files, 1 property test, 1 manual criterion, no stubs. `lock-skip-markers.test.ts` drives
`createLock` with a fake list command and skip patterns resolved by `parseVerificationConfig`/`resolveEffectiveConfig`
from a profile without `skip_patterns`. `test-scan-regex.test.ts` covers the static scan of suites with regex literals
and division operators. `lock-command-warnings.test.ts` is amended for AC-5 (manual: the amended test passes today).

## Tests

- `integrations/specsmd/src/gate/tests/lock-skip-markers.test.ts` - default skip patterns, skipIf/runIf violations, accepted carried markers, all-conditional file kept as runner, it.skip to it.skipIf - conditional-skip-lock-markers AC-1, AC-2, AC-3, EC-2
- `integrations/specsmd/src/gate/tests/test-scan-regex.test.ts` - regex literals in suite bodies, division operators, property - conditional-skip-lock-markers AC-4, EC-1
- `integrations/specsmd/src/gate/loop/lock-command-warnings.test.ts` - text warning lines compared with JSON warnings message by message (amended) - conditional-skip-lock-markers AC-5

## Stubs

None.

## Traceability

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "conditional-skip-lock-markers#AC-1":
    tests:
      - "integrations/specsmd/src/gate/tests/lock-skip-markers.test.ts::lock skip markers > the default skip patterns include skipIf and runIf and an explicit skip_patterns list replaces them"
      - "integrations/specsmd/src/gate/tests/lock-skip-markers.test.ts::lock skip markers > a locked plain it rewritten as it.skipIf is a skip-marker violation"
      - "integrations/specsmd/src/gate/tests/lock-skip-markers.test.ts::lock skip markers > a locked plain test rewritten as test.runIf is a skip-marker violation"
      - "integrations/specsmd/src/gate/tests/lock-skip-markers.test.ts::lock skip markers > a locked test wrapped into describe.skipIf is a skip-marker violation"
  "conditional-skip-lock-markers#AC-2":
    tests:
      - "integrations/specsmd/src/gate/tests/lock-skip-markers.test.ts::lock skip markers > skipIf and runIf in both epochs are accepted and the new epoch records the skip marker"
  "conditional-skip-lock-markers#AC-3":
    tests:
      - "integrations/specsmd/src/gate/tests/lock-skip-markers.test.ts::lock skip markers > a file absent from the runner list with only conditionally skipped tests keeps names_source runner"
  "conditional-skip-lock-markers#AC-4":
    tests:
      - "integrations/specsmd/src/gate/tests/test-scan-regex.test.ts::static scan with regex literals > a regex literal with a closing parenthesis in a describe body keeps the suite prefix of later tests"
      - "integrations/specsmd/src/gate/tests/test-scan-regex.test.ts::static scan with regex literals > a regex literal in a nested describe keeps the ancestor suite"
      - "integrations/specsmd/src/gate/tests/test-scan-regex.test.ts::static scan with regex literals > a regex literal in describe.each bodies with a literal and a non-literal title keeps the suite prefix"
      - "integrations/specsmd/src/gate/tests/test-scan-regex.test.ts::static scan with regex literals > an assertion pattern inside a regex literal keeps the assertion count while the suite prefix is kept"
  "conditional-skip-lock-markers#AC-5":
    manual: "Test-only change: the lock command already prints warnings consistently, so no test can fail before implementation. Checked at review of the amended integrations/specsmd/src/gate/loop/lock-command-warnings.test.ts, which compares the text warning lines with the JSON warnings message by message."
  "conditional-skip-lock-markers#EC-1":
    tests:
      - "integrations/specsmd/src/gate/tests/test-scan-regex.test.ts::static scan with division operators > division inside a suite body is not a regex literal and a later regex literal still works"
  "conditional-skip-lock-markers#EC-2":
    tests:
      - "integrations/specsmd/src/gate/tests/lock-skip-markers.test.ts::lock skip markers > it.skip rewritten as it.skipIf adds no violation and keeps one skip marker"
properties:
  - { ref: "conditional-skip-lock-markers#EC-1", test: "integrations/specsmd/src/gate/tests/test-scan-regex.test.ts::static scan properties of division operators > for any suite body of tests and division expressions, the names are the tests with the suite prefix" }
extensions:
  "f-9e40de56ce73": { tests: ["integrations/specsmd/src/gate/tests/lock-skip-markers-fixes.test.ts::lock skip markers hidden by formatting > a locked plain it rewritten as it.skipIf with a space before the argument list is a skip-marker violation", "integrations/specsmd/src/gate/tests/lock-skip-markers-fixes.test.ts::lock skip markers hidden by formatting > a locked plain it rewritten as it.skipIf with a comment before the argument list is a skip-marker violation", "integrations/specsmd/src/gate/tests/lock-skip-markers-fixes.test.ts::lock skip markers hidden by formatting > a locked plain it rewritten as it . skipIf with spaces around the dot is a skip-marker violation", "integrations/specsmd/src/gate/tests/lock-skip-markers-fixes.test.ts::lock skip markers hidden by formatting > scanTestFile with the default skip patterns counts test.runIf with a space before the argument list"], epoch: 3 }
  "f-b5fef4ae318d": { tests: ["integrations/specsmd/src/gate/tests/lock-skip-markers-fixes.test.ts::lock skip markers hidden by formatting > a locked plain it rewritten as it.skipIf with a space before the argument list is a skip-marker violation", "integrations/specsmd/src/gate/tests/lock-skip-markers-fixes.test.ts::lock skip markers hidden by formatting > a locked plain it rewritten as it.skipIf with a comment before the argument list is a skip-marker violation", "integrations/specsmd/src/gate/tests/lock-skip-markers-fixes.test.ts::lock skip markers hidden by formatting > a locked plain it rewritten as it . skipIf with spaces around the dot is a skip-marker violation", "integrations/specsmd/src/gate/tests/lock-skip-markers-fixes.test.ts::lock skip markers hidden by formatting > scanTestFile with the default skip patterns counts test.runIf with a space before the argument list"], epoch: 3 }
  "f-89dbcccab566": { tests: ["integrations/specsmd/src/gate/tests/lock-skip-markers-fixes.test.ts::lock names of a scan-locked file with only conditional tests > a scan-locked file replaced by one it.skipIf test absent from the runner list is refused with the removed names"], epoch: 3 }
  "f-2e79b9c58157": { tests: ["integrations/specsmd/src/gate/tests/test-scan-division.test.ts::static scan with divisions after operands > a division after a closing parenthesis and an identifier does not swallow a parenthesis of the suite body"], epoch: 3 }
  "f-30af7c3ef78d": { tests: ["integrations/specsmd/src/gate/tests/lock-skip-markers-fixes.test.ts::lock names of a scan-locked file with only conditional tests > a file absent from the runner list with a plain and an it.skipIf test is recorded as scan with both names"], epoch: 3 }
```

## Properties

- `conditional-skip-lock-markers#EC-1`: for any suite body of 1 to 4 tests, each preceded by a division expression and a regex literal with `)`, the scanned names equal the tests with the suite prefix plus the later describe - `integrations/specsmd/src/gate/tests/test-scan-regex.test.ts::static scan properties of division operators > for any suite body of tests and division expressions, the names are the tests with the suite prefix`; generator: unique lowercase names and a pick of four division forms, 25 runs

## Manual Criteria

- `conditional-skip-lock-markers#AC-5`: test-only change, the production behaviour already holds, so no test can fail before implementation; checked at review of the amended `lock-command-warnings.test.ts`.

## Extensions

- `f-9e40de56ce73` (epoch 3): skip pattern hidden by whitespace or comment before the argument list - `integrations/specsmd/src/gate/tests/lock-skip-markers-fixes.test.ts::lock skip markers hidden by formatting > a locked plain it rewritten as it.skipIf with a space before the argument list is a skip-marker violation`, `integrations/specsmd/src/gate/tests/lock-skip-markers-fixes.test.ts::lock skip markers hidden by formatting > a locked plain it rewritten as it.skipIf with a comment before the argument list is a skip-marker violation`, `integrations/specsmd/src/gate/tests/lock-skip-markers-fixes.test.ts::lock skip markers hidden by formatting > a locked plain it rewritten as it . skipIf with spaces around the dot is a skip-marker violation`, `integrations/specsmd/src/gate/tests/lock-skip-markers-fixes.test.ts::lock skip markers hidden by formatting > scanTestFile with the default skip patterns counts test.runIf with a space before the argument list`
- `f-b5fef4ae318d` (epoch 3): skip pattern hidden by whitespace around the dot or before the argument list - `integrations/specsmd/src/gate/tests/lock-skip-markers-fixes.test.ts::lock skip markers hidden by formatting > a locked plain it rewritten as it.skipIf with a space before the argument list is a skip-marker violation`, `integrations/specsmd/src/gate/tests/lock-skip-markers-fixes.test.ts::lock skip markers hidden by formatting > a locked plain it rewritten as it.skipIf with a comment before the argument list is a skip-marker violation`, `integrations/specsmd/src/gate/tests/lock-skip-markers-fixes.test.ts::lock skip markers hidden by formatting > a locked plain it rewritten as it . skipIf with spaces around the dot is a skip-marker violation`, `integrations/specsmd/src/gate/tests/lock-skip-markers-fixes.test.ts::lock skip markers hidden by formatting > scanTestFile with the default skip patterns counts test.runIf with a space before the argument list`
- `f-89dbcccab566` (epoch 3): scan-locked file with only conditional tests becomes runner and skips the names comparison - `integrations/specsmd/src/gate/tests/lock-skip-markers-fixes.test.ts::lock names of a scan-locked file with only conditional tests > a scan-locked file replaced by one it.skipIf test absent from the runner list is refused with the removed names`
- `f-2e79b9c58157` (epoch 3): division after an operand taken for a regex literal (not-reproduced expected) - `integrations/specsmd/src/gate/tests/test-scan-division.test.ts::static scan with divisions after operands > a division after a closing parenthesis and an identifier does not swallow a parenthesis of the suite body`
- `f-30af7c3ef78d` (epoch 3): mixed plain/conditional file absent from the runner list stays scan (not-reproduced expected) - `integrations/specsmd/src/gate/tests/lock-skip-markers-fixes.test.ts::lock names of a scan-locked file with only conditional tests > a file absent from the runner list with a plain and an it.skipIf test is recorded as scan with both names`
- `f-d608fb54c989` (naming) and `f-425d5c2abd52` (notes): no test needed

## Amendments

- Conflict `c-148602de1766`, resolved test-wrong by Egor Morozov: `integrations/specsmd/src/gate/tests/config.test.ts::parseVerificationConfig (AC-1) > fills the assertion and skip patterns of design 4.13 when the profile omits them`. The expected default `skip_patterns` now end with `".skipIf("`, `".runIf("` after `"xit("`, as required by `conditional-skip-lock-markers#AC-1` (plan Public interfaces item 1). Test title unchanged; traceability block unchanged.
