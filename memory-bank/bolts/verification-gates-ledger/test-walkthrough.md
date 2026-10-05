---
stage: test
bolt: verification-gates-ledger
created: 2026-10-05T21:44:30Z
---

## Test Report: verification-gates (ledger bolt)

### Summary

- **Tests**: 252/252 passed in 7 ledger test files; 515 tests in 20 files across the package
- **Coverage**: `src/gate/ledger` 96.1% statements, 92.89% branches, 100% functions; package 96.04% statements, 91.38% branches (thresholds 80/75)
- **Checks**: root `npm run check` exit 0: typecheck, lint with zero warnings, format check, vitest with coverage

### Test Files

- [x] `src/gate/ledger/validate.test.ts` - report rules per role, tree checks, parse errors with byte offsets, verdict and ledger validation, schema files vs validators agreement
- [x] `src/gate/ledger/fingerprint.test.ts` - fingerprint, id, group formulas; line-shift and whitespace properties; dedup; baseline states
- [x] `src/gate/ledger/ledger.test.ts` - ingestion, rounds order, FIXED/REFUTED/ACCEPTED transitions, regressions, suppression, load-bearing table, forward-only property over random operation sequences
- [x] `src/gate/ledger/triage.test.ts` - triage plan, majority tally, severity adjustment, missing and superseded verdicts, verdict file reader
- [x] `src/gate/ledger/render.test.ts` - golden files, section order, entry fields, escaping, determinism, empty ledger
- [x] `src/gate/ledger/ledger-file.test.ts` - canonical bytes, atomic write, corrupt-file errors without overwrite
- [x] `src/gate/ledger/performance.test.ts` - 200 findings ingested, triaged, tallied, rendered and validated under 2 s

### Acceptance Criteria Validation

findings-schema-validation
- ✅ **valid security report passes, normalized snippet and ranges**: `validateReport: valid reports > passes a valid security report and normalizes whitespace in the snippet`; `field rules > fails severity and confidence out of range`
- ✅ **security finding without CWE rule or attack fails with a JSON pointer**: `fails a security finding without a CWE rule with a JSON pointer`, `... without attack ...`
- ✅ **functional report missing an ac_verdicts entry names the criterion**: `fails a functional report missing an ac_verdicts entry and names the criterion`
- ✅ **medium or higher functional/edge-case finding without repro fails**: `requires repro for functional and edge-case findings of severity >= medium`
- ✅ **snippet absent at cited lines: evidence_mismatch, confidence capped at 0.5**: `keeps a finding whose snippet is absent at the cited lines with evidence_mismatch and confidence 0.5`
- ✅ **schema files and TS validator agree**: `schema files agree with the validators` (34 report, 10 verdict, 5 ledger fixtures)
- ✅ **Edge cases**: path outside repository, line range beyond file, unknown fields dropped, empty findings valid, non-JSON with byte offset (`parseJsonText` table)

fingerprint-and-dedup
- ✅ **formulas**: `computes fingerprint = sha256(...)`, `derives id ...`, `computes group ...`
- ✅ **line shift stable (property)**: `ignores line numbers: shifted lines keep fingerprint, id and group (property)`
- ✅ **two roles merged with maximum severity and confidence**: `dedupeFindings > merges the same fingerprint of two roles ...`
- ✅ **unchanged / absent / updated**: `baselineStates` tests
- ✅ **Edge cases**: same snippet merges and different snippets stay distinct, whitespace-only difference (property), rename gives new fingerprint and absent old one

ledger-state-machine
- ✅ **terminal statuses never exit (property)**: `property: forward-only state machine`; `rejects a transition out of every terminal status`
- ✅ **FIXED by gate with linked passing tests and absence**: `markFixed: OPEN -> FIXED > sets FIXED with resolution.by gate ...`
- ✅ **regression record and oscillation**: `creates a new OPEN record with regression_of and an -r<round> suffix ...`
- ✅ **REFUTED reported again is suppressed**: `adds a REFUTED fingerprint reported again to suppressed with reason refuted-earlier`
- ✅ **human acceptance with rationale and approver**: `accept: OPEN -> ACCEPTED` tests
- ✅ **load-bearing evaluation**: `evaluateLoadBearing` table (high/0.7 true; predates never)
- ✅ **Edge cases**: critical needs force flag, not-reproduced advisory and OPEN, corrupt ledger typed error without overwrite (`ledger-file.test.ts`), out-of-order rounds rejected

triage-vote-tally
- ✅ **triage plan with lenses**: `triagePlan` tests
- ✅ **two of three confirm; two of three refute with evidence; single predates; lower-one**: `tally` tests
- ✅ **missing verdict file reports INVALID-INPUT naming the file**: `reports INVALID-INPUT naming the missing verdict file`, `readVerdicts` tests
- ✅ **Edge cases**: refute without evidence is unverified, latest verdict per (finding, lens) wins with history, convergence low finding not planned

review-findings-render
- ✅ **golden byte for byte**, **header and section order**, **entry fields**, **deterministic twice**: `renderReviewFindings` tests
- ✅ **Edge cases**: Markdown escaping of pipes and backticks, empty ledger renders `none`

### Issues Found

- Lens ordering was initially asserted alphabetically in two tests and by design order in a third; the three expectations were made consistent with design 5.6 before any implementation existed for them. No test was weakened or removed.
- The golden files were generated once with `UPDATE_GOLDEN=1` and reviewed by hand against the rules of design 8.5.

### Notes

The red phase was observed for every test file (all failures were the not-implemented sentinel or a missing schema/fixture file) before implementation. `npm audit` advisories are inherited from the scaffold bolt.
