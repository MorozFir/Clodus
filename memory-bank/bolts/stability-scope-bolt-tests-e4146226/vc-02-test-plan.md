---
stage: test
bolt: stability-scope-bolt-tests-e4146226
created: 2026-10-14T14:30:00Z
---

# Test Plan - stability-scope

## Summary

One new test file with 9 example tests and 1 property test (10 tests). No stubs (no production interface is added).
Existing fixtures that exercise the stability step now write a traceability block (`green.test.ts`,
`green-unreported.test.ts`, `green-unreported-edge.test.ts`); the `n/a` case of `green.test.ts` expects the reason
`no bolt tests`.

## Tests

- `integrations/specsmd/src/gate/tests/green-stability-scope.test.ts` - stability scope of the green gate: selection of planned locked ids, unlocked planned ids, `n/a` cases,
  flaky and unreported classification of selected ids (stability-bolt-tests#AC-1..AC-4).

## Stubs

None.

## Traceability

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "stability-bolt-tests#AC-1":
    tests:
      - "integrations/specsmd/src/gate/tests/green-stability-scope.test.ts::green stability scope > selects exactly the planned criteria, property and extension ids in every rerun"
      - "integrations/specsmd/src/gate/tests/green-stability-scope.test.ts::green stability scope > does not select an unplanned locked test of a changed test file"
      - "integrations/specsmd/src/gate/tests/green-stability-scope.test.ts::green stability scope > selects a planned locked test of a test file unchanged since the base commit"
  "stability-bolt-tests#AC-2":
    tests:
      - "integrations/specsmd/src/gate/tests/green-stability-scope.test.ts::green stability scope > does not select, report flaky or report unreported a planned id missing from the lock"
  "stability-bolt-tests#AC-3":
    tests:
      - "integrations/specsmd/src/gate/tests/green-stability-scope.test.ts::green stability scope > is n/a with reason no bolt tests when the test plan file is missing"
      - "integrations/specsmd/src/gate/tests/green-stability-scope.test.ts::green stability scope > is n/a with reason no bolt tests when the test plan has no traceability block"
      - "integrations/specsmd/src/gate/tests/green-stability-scope.test.ts::green stability scope > is n/a with reason no bolt tests when every planned id is missing from the lock"
  "stability-bolt-tests#AC-4":
    tests:
      - "integrations/specsmd/src/gate/tests/green-stability-scope.test.ts::green stability scope > classes a planned id failing in one rerun as flaky and ignores a failing unplanned test"
      - "integrations/specsmd/src/gate/tests/green-stability-scope.test.ts::green stability scope > classes a planned id absent from every rerun report as unreported with its names source"
properties:
  - { ref: "stability-bolt-tests#AC-1", test: "integrations/specsmd/src/gate/tests/green-stability-scope.test.ts::green stability scope properties > selects exactly the locked bolt ids for any partition of locked names" }
extensions: {}
```

## Properties

- `stability-bolt-tests#AC-1`: for any subset of the locked names planned (plus an unlocked planned id), the rerun selection is exactly the planned locked names, and no rerun happens for an empty set - `integrations/specsmd/src/gate/tests/green-stability-scope.test.ts::green stability scope properties > selects exactly the locked bolt ids for any partition of locked names`; generator: subsets of six locked names, boolean for an extra unlocked id.

## Manual Criteria

None.

## Extensions

None.
