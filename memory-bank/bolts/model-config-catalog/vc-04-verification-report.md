---
stage: report
bolt: model-config-catalog
created: 2026-10-14T17:02:19Z
---

# Verification Report - model-config

Written from `aidlc-gate report --bolt model-config-catalog --json`. The detailed finding list is in
`review-findings.md`, rendered by the gate.

## Summary

- **Bolt**: model-config-catalog
- **Base commit**: e2ac46e1f637ad5c8489a745114260c243b778e6
- **Reviewed tree**: 923019fcf733a0d671957968f1241918d6a89842 (green-1-1)
- **Rounds**: 2 (extra rounds granted: 1)
- **Last decision**: done (clean)
- **Findings**: 0 OPEN, 5 FIXED, 1 REFUTED, 6 ACCEPTED (12 total; critical 0, high 0, medium 0 after the fix round,
  low 9, info 3)

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 8 | 0 | escalate | decision-needed |
| 2 | ok | ok | ok | 4 new (5 fixed) | 0 | done | clean |

Round 1 escalated on `decision-needed` (f-a03fd44bed5a `inherit`, f-c9044006b93b refuted). The extra round was granted
by Egor Morozov to fix the medium finding f-617bb7caaaf1 and the cheap low/info findings of the definition fallback.
Round 2 escalated on `decision-needed` (f-183f04a74ec9); after the dispositions below `decide` returned `done`.

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 0 | pass; 30 planned tests, classes not-implemented 28, assertion 2 | `verification/gates/red-0-1.json` |
| green | 0 | 1 | 0 | pass; changed-line coverage 0.9313 | `verification/gates/green-0-1.json` |
| red | 1 | 1 | 0 | pass (findings); linked f-617bb7caaaf1, f-a03fd44bed5a, f-ae4fcbd7bdec, f-f40e0f8219e6, f-f64783aa2d90; not reproduced f-8023012700e7 | `verification/gates/red-1-1.json` |
| green | 1 | 1 | 0 | pass; changed-line coverage 0.935 | `verification/gates/green-1-1.json` |

- Changed-line coverage: 0.935 (threshold 0.8); changed-branch coverage threshold 0.75: pass
- Stability runs: 3 over 38 bolt tests, flaky tests: none
- Mutation (advisory): not configured
- Build, typecheck, lint and the full test suite: pass in every green run

## Findings by Status

### OPEN

None.

### FIXED

Fixed in the extra round (commit 9bed0c3), repro tests in
`integrations/specsmd/src/models/catalog/definition-findings.test.ts`:

- f-617bb7caaaf1 (medium): definition model line with a YAML comment or quotes resolved to null
- f-f64783aa2d90 (low): BOM-prefixed definition file lost its frontmatter
- f-a03fd44bed5a (low): `model: inherit` was returned as a model id
- f-ae4fcbd7bdec (info): definition model value starting with `-` was accepted
- f-f40e0f8219e6 (low): unreadable role definition raised a raw Node error instead of `ModelConfigError`

### REFUTED

- f-c9044006b93b (low): resolveFromDefinition collapses every failure reason into null; refuted as
  `not-required-by-spec` (the missing-discovery failure belongs to `model-resolution-core`, plan D6)

### ACCEPTED

All approved by Egor Morozov (kind `accepted`):

- f-8023012700e7 (low): not reproduced; the added test
  `coverage-findings.test.ts::coverage findings > f-8023012700e7 every role definition file matches the catalogue at medium`
  reads the actual frontmatter of every `aidlc-*` role and passes
- f-183f04a74ec9 (low): a YAML error in role frontmatter yields no definition model; definitions are reviewed
  repository files that the client also rejects, and the resolver then applies its missing-discovery rule
- f-123ebe035847 (low): test-strength gap for the lower-case kebab rule of stage keys; covered by the property test
  and fixed examples, one anchored pattern in the implementation
- f-5f7cba34346e (low): test-strength gap for `tier` with `by_complexity`; enforced by the shared stage rule check
  covered in `model-config-schema`
- f-6c99131326d6 (info): definition removed between the existence check and the read raises `ModelConfigError`
- f-c8e806d2a7b7 (info): `roleStageKey` does not check the prefix; callers pass only `aidlc-` names

### Pre-existing

None.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 371 files | CP-B Egor Morozov |
| 2 | extension | f-617bb7caaaf1, f-8023012700e7, f-a03fd44bed5a, f-ae4fcbd7bdec, f-f40e0f8219e6, f-f64783aa2d90 | `coverage-findings.test.ts`, `definition-findings.test.ts` (373 files) | gate (additive) |

## Residual Risks

- The six accepted findings above; none is load-bearing. Test-strength gaps f-123ebe035847 and f-5f7cba34346e
  leave two validation rules covered indirectly.
- The coverage check classifies every skill file: a new upstream or overlay skill (for example the planned
  `model-setup.md` of `model-delegation-aidlc-wiring`) fails the coverage test until it is mapped or listed as a
  non-stage skill. This is the intended drift detection.

## Manual Criteria

None.

## CP-C Options

1 - **Approve**: record `aidlc-gate checkpoint --bolt model-config-catalog --name report --approved-by <human>`, then
    run `aidlc-gate complete-check --bolt model-config-catalog` and
    `node .specsmd/aidlc/scripts/bolt-complete.cjs model-config-catalog`
2 - **Fix now**: not available, the extra round is used
3 - **Accept**: done for all remaining findings
4 - **Defer**: not needed
