---
stage: test
bolt: {bolt-id}
created: {YYYY-MM-DDTHH:MM:SSZ}
---

# Test Plan - {unit-name}

## Summary

{Number of test files, tests and property tests; how tests are organised; which stubs were created and why}

## Tests

- `{test-file}` - {behaviour covered, criteria references}
- `{test-file}` - {behaviour covered, criteria references}

## Stubs

- `{stub-file}` - {interface provided; returns zero values or raises the sentinel error}

## Traceability

The gates read exactly one fenced block with the info string `yaml aidlc-traceability` from this file, so keep a
single block and keep its keys unchanged. Test ids are `<file>::<full test name>`: the vitest full name joins the
describe and test titles with ` > `; Go uses `TestName/subtest`. Every criterion from `vc-01-plan.md` appears under
`criteria` with either `tests` or a `manual` reason. `criteria` stays a flat map keyed by criterion reference however
many criteria the bolt has; it is not split or paginated. Write `properties: []` when there are no property tests and
`extensions: {}` until the verify loop adds entries.

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "{story-slug}#AC-1": { tests: ["{test-file}::{full test name}"] }
  "{story-slug}#EC-1": { manual: "{why it cannot be automated; where and when it is checked}" }
properties:
  - { ref: "{story-slug}#AC-{n}", test: "{test-file}::{full test name}" }
extensions:
  "{finding-id}": { tests: ["{test-file}::{full test name}"], epoch: 2 }
```

## Properties

- `{story-slug}#AC-{n}`: {property statement} - `{test-file}::{full test name}`; generator: {input domain}

## Manual Criteria

- `{story-slug}#EC-{n}`: {reason it is not automated}; checked at {CP-C or another named step}

## Extensions

Tests added in the verify loop, one entry per load-bearing finding. Record the same links in the `extensions` map of
the traceability block with the lock epoch that included them.

- `{finding-id}` (epoch {n}): {finding title} - `{test-file}::{full test name}`
