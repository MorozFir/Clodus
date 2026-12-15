---
stage: test
bolt: integration-suite-discover-stability-6d7e2dab
created: 2026-11-06T21:00:00Z
---

# Test Plan - integration-suite

## Summary

Three test files, 23 tests added (6 in `discover.test.ts`, 13 in `candidates.test.ts`, 4 in `reserved-ids.test.ts`, counting each `it.each` row), no new property tests. The existing property test in `discover.test.ts` ("any candidate id is rejected exactly when it fails the id pattern (property)") is changed: its oracle now also expects exit 5 and unchanged files for `__proto__`, `constructor` and `prototype`, so the result no longer depends on the seed. The three ids are covered by example tests with fixed inputs. No stubs: the tests need no new interface.

Plan decision under test: the ids `__proto__`, `constructor`, `prototype` are rejected with exit 5 and no file is written, the same as other invalid ids; the rejection happens at candidate parsing (candidate file and list command output).

Expected state before implementation: 12 tests of `candidates.test.ts` fail on an assertion (the parsers accept the reserved ids today; the rejection currently happens later in `models/discover/discover.ts`). The tests of `discover.test.ts` for the reserved ids and of `reserved-ids.test.ts` describe behaviour that already holds (exit 5 from the later check, `scanForbiddenKeys` on read-back); they are regression guards for the final behaviour and pass before and after the change.

## Counterexample of the random failure (AC-1 input)

Reproduced with the recorded seed `-1702337130` against the property as it stood before this bolt (oracle: exit 0 and the id stored for every id matching `/^[A-Za-z0-9._:/@-]+$/` without a leading dash; `numRuns: 25`):

```
Property failed after 4 tests
{ seed: -1702337130, path: "3", endOnFailure: true }
Counterexample: ["__proto__"]
```

Cause: `__proto__` matches the id pattern, so the oracle expected exit 0 and `tiers.fast == { models: ["__proto__"] }`; the command rejects the id with exit 5 (`candidate model id "__proto__" is a reserved key`, `models/discover/discover.ts`). The generator `fc.string()` yields `__proto__` only for some seeds, which made the failure appear at random under a different seed. The same holds for `constructor` and `prototype` when generated. The fix is in the oracle and in moving the rejection to candidate parsing; no random seed is needed afterwards.

## Tests

- `integrations/specsmd/src/models/cli/discover.test.ts` - AC-2: one example test per reserved id (exit 5, id named in stderr, project and personal file unchanged), the same ids next to a valid id (whole run rejected, files unchanged); the property test keeps its generators and excludes the reserved ids from the accept branch.
- `integrations/specsmd/src/models/discover/candidates.test.ts` - AC-2: `parseCandidateFile` rejects each reserved id with the path `models[0].id`; `parseListOutput` rejects each reserved id as a plain line, as a JSON string and as a JSON object id; ids that only contain a reserved word (`constructor-1`, `my-prototype`, `__proto__x`) stay valid.
- `integrations/specsmd/src/models/discover/reserved-ids.test.ts` - AC-3: an id written by `discover` and read back through `loadProjectRules` leaves `Object.prototype` unchanged and yields plain objects; a stored `__proto__`, `constructor` or `prototype` key in an existing client file either fails with `ModelConfigError` or loads, and in both cases no prototype changes.

## Stubs

none

## Traceability

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "discover-reserved-ids#AC-1": { manual: "The counterexample is documentation: it is recorded in this plan and copied into vc-03-implementation-notes.md by the implementer; checked at CP-C by reading the notes." }
  "discover-reserved-ids#AC-2":
    tests:
      - "integrations/specsmd/src/models/discover/candidates.test.ts::reserved candidate ids > a candidate file rejects the id __proto__"
      - "integrations/specsmd/src/models/discover/candidates.test.ts::reserved candidate ids > a candidate file rejects the id constructor"
      - "integrations/specsmd/src/models/discover/candidates.test.ts::reserved candidate ids > a candidate file rejects the id prototype"
      - "integrations/specsmd/src/models/discover/candidates.test.ts::reserved candidate ids > a plain list line rejects the id __proto__"
      - "integrations/specsmd/src/models/discover/candidates.test.ts::reserved candidate ids > a plain list line rejects the id constructor"
      - "integrations/specsmd/src/models/discover/candidates.test.ts::reserved candidate ids > a plain list line rejects the id prototype"
      - "integrations/specsmd/src/models/discover/candidates.test.ts::reserved candidate ids > a JSON list rejects the id __proto__ as a string"
      - "integrations/specsmd/src/models/discover/candidates.test.ts::reserved candidate ids > a JSON list rejects the id constructor as a string"
      - "integrations/specsmd/src/models/discover/candidates.test.ts::reserved candidate ids > a JSON list rejects the id prototype as a string"
      - "integrations/specsmd/src/models/discover/candidates.test.ts::reserved candidate ids > a JSON list rejects the id __proto__ in an object"
      - "integrations/specsmd/src/models/discover/candidates.test.ts::reserved candidate ids > a JSON list rejects the id constructor in an object"
      - "integrations/specsmd/src/models/discover/candidates.test.ts::reserved candidate ids > a JSON list rejects the id prototype in an object"
  "discover-reserved-ids#AC-3": { manual: "Guard already exists in scanForbiddenKeys; regression tests in reserved-ids.test.ts run at the green gate and pass before and after the change." }
  "discover-reserved-ids#AC-4": { manual: "Stability, not a behaviour test: shown by 20 consecutive runs of discover.test.ts in the stability re-runs of the green gate and recorded in vc-04-verification-report.md; checked at CP-C." }
properties: []
extensions: {}
```

## Properties

- `discover-reserved-ids#AC-2`: For any candidate id, `aidlc-models discover` SHALL exit 5 and leave both files unchanged exactly when the id fails the id pattern, starts with a dash, or is one of `__proto__`, `constructor`, `prototype`; otherwise it SHALL exit 0 and store the id - `integrations/specsmd/src/models/cli/discover.test.ts::discover command > any candidate id is rejected exactly when it fails the id pattern (property)`; generator: `fc.oneof` of a regex-matched id string and an arbitrary string of length 1 to 10, 25 runs.

## Manual Criteria

- `discover-reserved-ids#AC-1`: the counterexample is a documentation item (recorded above and in `vc-03-implementation-notes.md`); checked at CP-C
- `discover-reserved-ids#AC-4`: 20 consecutive runs are a stability measure, not a behaviour; checked by the stability re-runs of the green gate and `vc-04-verification-report.md` at CP-C

## Extensions

none

## Regression guards

The tests that pass before the change stay in the test files and run at the green gate, but are not planned tests, because the red gate refuses a planned test that passes: the CLI rejection tests in `discover.test.ts`, the updated property test, and `reserved-ids.test.ts`.
