---
stage: test
bolt: bolt-execution-effort-93c27685
created: 2026-11-02T02:00:00Z
---

# Test Plan - bolt-execution

## Summary

Three test files, 16 tests, 1 property test. Table-style cases cover the per-model effort list, the fallback to the
client map, ties and the mapped client effort; CLI tests drive `aidlc-models resolve` and `aidlc-models doctor` on
fixture roots; coverage tests use in-memory catalogues. No stubs: the tests use existing exports and fail by assertion.

## Tests

- `integrations/specsmd/src/models/resolve/effort-per-model.test.ts` - per-model effort list, replacement note, client map fallback, empty list, ties, `client_effort`, property; `effort-per-model#AC-1`
- `integrations/specsmd/src/models/cli/effort-per-model-cli.test.ts` - `resolve` output note (`effort-per-model#AC-1`), doctor error row note in JSON and table (`effort-per-model#AC-2`)
- `integrations/specsmd/src/models/catalog/orphan-exemption.test.ts` - stale exemption report, live exemption, defaults; `effort-per-model#AC-3`

## Stubs

none

## Traceability

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "effort-per-model#AC-1":
    tests:
      - "integrations/specsmd/src/models/resolve/effort-per-model.test.ts::effort support of the resolved model > effort not in the per-model list is replaced by the nearest effort of that model with a note"
      - "integrations/specsmd/src/models/resolve/effort-per-model.test.ts::effort support of the resolved model > effort in the client map but not in the model list is replaced"
      - "integrations/specsmd/src/models/resolve/effort-per-model.test.ts::effort support of the resolved model > effort inside the per-model list is kept without a note"
      - "integrations/specsmd/src/models/resolve/effort-per-model.test.ts::effort support of the resolved model > a model without a list keeps the client map behaviour"
      - "integrations/specsmd/src/models/resolve/effort-per-model.test.ts::effort support of the resolved model > an empty per-model list is treated as no list and the client map applies"
      - "integrations/specsmd/src/models/resolve/effort-per-model.test.ts::effort support of the resolved model > equal distance between two supported efforts takes the higher one"
      - "integrations/specsmd/src/models/resolve/effort-per-model.test.ts::effort support of the resolved model > equal distance takes the lower one with on_unavailable nearest-lower"
      - "integrations/specsmd/src/models/resolve/effort-per-model.test.ts::effort support of the resolved model > client_effort is the client map value of the replacement effort"
      - "integrations/specsmd/src/models/resolve/effort-per-model.test.ts::effort support of the resolved model > for any effort and non-empty list the resolved effort belongs to the list and none is nearer (property)"
      - "integrations/specsmd/src/models/cli/effort-per-model-cli.test.ts::effort per model on the command line > resolve uses the nearest effort of the resolved model and prints the note"
  "effort-per-model#AC-2":
    tests:
      - "integrations/specsmd/src/models/cli/effort-per-model-cli.test.ts::effort per model on the command line > doctor error row of a stage without discovered models shows the replacement note in notes and in the table"
  "effort-per-model#AC-3":
    tests:
      - "integrations/specsmd/src/models/catalog/orphan-exemption.test.ts::orphan exemption > an exemption for a key absent from the catalogue is reported as stale"
      - "integrations/specsmd/src/models/catalog/orphan-exemption.test.ts::orphan exemption > an exemption for a key that a source maps to is reported as stale"
      - "integrations/specsmd/src/models/catalog/orphan-exemption.test.ts::orphan exemption > an exemption for an unmapped catalogue key is live and hides the orphan"
      - "integrations/specsmd/src/models/catalog/orphan-exemption.test.ts::orphan exemption > stale exemptions are sorted"
      - "integrations/specsmd/src/models/catalog/orphan-exemption.test.ts::orphan exemption > with the default exemption list nothing is stale"
properties:
  - { ref: "effort-per-model#AC-1", test: "integrations/specsmd/src/models/resolve/effort-per-model.test.ts::effort support of the resolved model > for any effort and non-empty list the resolved effort belongs to the list and none is nearer (property)" }
extensions: {}
```

## Properties

- `effort-per-model#AC-1`: for any effort and any non-empty per-model effort list, the resolved effort belongs to the list and no list member is strictly nearer - `integrations/specsmd/src/models/resolve/effort-per-model.test.ts::effort support of the resolved model > for any effort and non-empty list the resolved effort belongs to the list and none is nearer (property)`; generator: effort from the four levels, non-empty subset of the four levels

## Manual Criteria

none

## Extensions

none

## Amendments

- Conflict `c-867d2e860a4c` (resolved test-wrong): `integrations/specsmd/src/models/catalog/coverage.test.ts` amended. The `checkCoverage` result expectation and the `formatCoverage` clean fixture now include `staleExemptions: []` (story `effort-per-model#AC-3`; field required by `orphan-exemption.test.ts`). Other tests in the file are unchanged.
