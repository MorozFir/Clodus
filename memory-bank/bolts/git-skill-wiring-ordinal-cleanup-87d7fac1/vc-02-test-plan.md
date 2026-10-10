---
stage: test
bolt: git-skill-wiring-ordinal-cleanup-87d7fac1
created: 2026-10-10T15:30:00Z
---

# Test Plan - git-skill-wiring

## Summary

Three test files in `integrations/specsmd/test/`, 7 planned tests and 5 unplanned regression tests; no stubs. The
tests read the materialized files (`.specsmd/aidlc/`, `CLAUDE.md`, `vendor/specsmd/UPSTREAM.yaml`) and run
`bolt-complete.cjs`, `artifact-validator.cjs` and `aidlc-sync verify` as subprocesses (scripts in a temporary
directory with a fake `memory-bank/`). The two properties of the plan are checked as case tables of numeric ids inside
the two script tests (no randomized generator: each case starts a process).

## Tests

- `integrations/specsmd/test/vendored-ids-scan.test.ts` - ordinal scan of every file of `.specsmd/aidlc/`, patch `ordinal-ids-cleanup`, `aidlc-sync verify`; `replace-ordinal-examples#AC-1`, `#AC-3`.
- `integrations/specsmd/test/vendored-ids-scripts.test.ts` - numeric id rejection in `bolt-complete.cjs` and `artifact-validator.cjs`; `reject-numeric-ids-in-scripts#AC-1`, `#AC-2`.
- `integrations/specsmd/test/vendored-ids-docs.test.ts` - R10 formats in `CLAUDE.md` section 4, `memory-bank.yaml` naming and four skills; `hashed-id-rules-in-project-docs#AC-1`, `#AC-2`, `#AC-3`.

Unplanned regression tests (pass before the change, not listed as planned tests):

- `integrations/specsmd/test/vendored-ids-scan.test.ts::ordinal scanner regression > stage artifact names are not reported` - `replace-ordinal-examples#AC-2`.
- `integrations/specsmd/test/vendored-ids-scan.test.ts::ordinal scanner regression > ordinal id examples are reported` - guards the scanner itself.
- `integrations/specsmd/test/vendored-ids-scripts.test.ts::vendored id scripts regression > bolt-complete completes a bolt with a hashed id` - `reject-numeric-ids-in-scripts#AC-3`.
- `integrations/specsmd/test/vendored-ids-scripts.test.ts::vendored id scripts regression > bolt-complete completes a bolt with a symbolic id` - `reject-numeric-ids-in-scripts#AC-3`.
- `integrations/specsmd/test/vendored-ids-scripts.test.ts::vendored id scripts regression > artifact-validator accepts symbolic and hashed folder names` - `reject-numeric-ids-in-scripts#AC-3`.

## Stubs

None. The tests compile against no production code.

## Traceability

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "replace-ordinal-examples#AC-1": { tests: ["integrations/specsmd/test/vendored-ids-scan.test.ts::vendored ordinal id cleanup > scans every file of .specsmd/aidlc/ for ordinal id patterns and finds none"] }
  "replace-ordinal-examples#AC-2": { manual: "The assertion passes before any change because the scanner excludes stage artifact names; proved by an unplanned regression test in vendored-ids-scan.test.ts; shown at CP-C" }
  "replace-ordinal-examples#AC-3": { tests: ["integrations/specsmd/test/vendored-ids-scan.test.ts::vendored ordinal id cleanup > patch ordinal-ids-cleanup is listed in UPSTREAM.yaml and aidlc-sync verify exits 0"] }
  "reject-numeric-ids-in-scripts#AC-1": { tests: ["integrations/specsmd/test/vendored-ids-scripts.test.ts::vendored id scripts > bolt-complete rejects a numeric bolt id with the symbolic format message"] }
  "reject-numeric-ids-in-scripts#AC-2": { tests: ["integrations/specsmd/test/vendored-ids-scripts.test.ts::vendored id scripts > artifact-validator reports an ordinal intent folder as invalid"] }
  "reject-numeric-ids-in-scripts#AC-3": { manual: "Existing behaviour passes before the change; proved by unplanned regression tests (symbolic and hashed ids complete a bolt and validate) in vendored-ids-scripts.test.ts; shown at CP-C" }
  "hashed-id-rules-in-project-docs#AC-1": { tests: ["integrations/specsmd/test/vendored-ids-docs.test.ts::hashed id rules in project docs > CLAUDE.md section 4 describes the R10 formats"] }
  "hashed-id-rules-in-project-docs#AC-2": { tests: ["integrations/specsmd/test/vendored-ids-docs.test.ts::hashed id rules in project docs > memory-bank.yaml naming carries the R10 formats and examples"] }
  "hashed-id-rules-in-project-docs#AC-3": { tests: ["integrations/specsmd/test/vendored-ids-docs.test.ts::hashed id rules in project docs > intent-create, units, story-create and bolt-plan state the id format and aidlc-git id new"] }
properties:
  - { ref: "reject-numeric-ids-in-scripts#AC-1", test: "integrations/specsmd/test/vendored-ids-scripts.test.ts::vendored id scripts > bolt-complete rejects a numeric bolt id with the symbolic format message" }
  - { ref: "reject-numeric-ids-in-scripts#AC-2", test: "integrations/specsmd/test/vendored-ids-scripts.test.ts::vendored id scripts > artifact-validator reports an ordinal intent folder as invalid" }
extensions:
  "f-799f5898364b": { tests: ["integrations/specsmd/test/vendored-ids-findings-docs.test.ts::hashed id rules findings > bolt-plan examples, frontmatter template and summary use hashed ids", "integrations/specsmd/test/vendored-ids-findings-docs.test.ts::hashed id rules findings > units naming pattern keeps the intent id out of unit slugs"], epoch: 2 }
  "f-a4d4882323db": { tests: ["integrations/specsmd/test/vendored-ids-findings-scripts.test.ts::vendored id scripts findings > bolt-complete rejects an ordinal id with a trailing path separator", "integrations/specsmd/test/vendored-ids-findings-scripts.test.ts::vendored id scripts findings > bolt-complete rejects bolt ids containing path separators"], epoch: 2 }
  "f-14e1c6cc2322": { tests: ["integrations/specsmd/test/vendored-ids-findings-scripts.test.ts::vendored id scripts findings > artifact-validator reports ordinal bolt, unit and story names as invalid"], epoch: 2 }
  "f-4eb60d29bde7": { tests: ["integrations/specsmd/test/vendored-ids-findings-scripts.test.ts::vendored id scripts findings > ordinal guard comments in bolt-complete and artifact-validator are bilingual"], epoch: 2 }
  "f-24ac69209a60": { tests: ["integrations/specsmd/test/vendored-ids-findings-docs.test.ts::hashed id rules findings > CLAUDE.md section 4 states that units and stories are slug-only"], epoch: 2 }
  "f-85ed2a883f6a": { tests: ["integrations/specsmd/test/vendored-ids-findings-docs.test.ts::hashed id rules findings > memory-bank.yaml bolt example is checked on its own"], epoch: 2 }
```

## Properties

- `reject-numeric-ids-in-scripts#AC-1`: any bolt id of only digits or digits followed by `-` is rejected with the symbolic format - case table `016`, `001`, `12345`, `001-name`, `016-analytics-tracker`.
- `reject-numeric-ids-in-scripts#AC-2`: any intent folder starting with digits and `-` is reported as invalid - case table `001-name`, `016-rag-indexing`, `123-x`.

## Manual Criteria

- `replace-ordinal-examples#AC-2`: passes before any change (stage artifact names are excluded by the scanner); proved by an unplanned regression test; checked at CP-C.
- `reject-numeric-ids-in-scripts#AC-3`: existing behaviour passes before the change; proved by unplanned regression tests; checked at CP-C.

## Extensions

- `f-799f5898364b` (epoch 2): bolt-plan and units id examples - `integrations/specsmd/test/vendored-ids-findings-docs.test.ts::hashed id rules findings > bolt-plan examples, frontmatter template and summary use hashed ids`; `integrations/specsmd/test/vendored-ids-findings-docs.test.ts::hashed id rules findings > units naming pattern keeps the intent id out of unit slugs`
- `f-a4d4882323db` (epoch 2): bolt-complete accepts a trailing-slash ordinal id - `integrations/specsmd/test/vendored-ids-findings-scripts.test.ts::vendored id scripts findings > bolt-complete rejects an ordinal id with a trailing path separator`; `integrations/specsmd/test/vendored-ids-findings-scripts.test.ts::vendored id scripts findings > bolt-complete rejects bolt ids containing path separators`
- `f-14e1c6cc2322` (epoch 2): validator ordinal bolt, unit, story names untested - `integrations/specsmd/test/vendored-ids-findings-scripts.test.ts::vendored id scripts findings > artifact-validator reports ordinal bolt, unit and story names as invalid`
- `f-4eb60d29bde7` (epoch 2): ordinal guard comments lack a Russian line - `integrations/specsmd/test/vendored-ids-findings-scripts.test.ts::vendored id scripts findings > ordinal guard comments in bolt-complete and artifact-validator are bilingual`
- `f-24ac69209a60` (epoch 2): section 4 slug-only statement unobserved - `integrations/specsmd/test/vendored-ids-findings-docs.test.ts::hashed id rules findings > CLAUDE.md section 4 states that units and stories are slug-only` (not-reproduced expected)
- `f-85ed2a883f6a` (epoch 2): bolt example of the naming block unobserved - `integrations/specsmd/test/vendored-ids-findings-docs.test.ts::hashed id rules findings > memory-bank.yaml bolt example is checked on its own` (not-reproduced expected)
