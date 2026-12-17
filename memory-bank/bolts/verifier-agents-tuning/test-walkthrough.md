---
stage: test
bolt: verifier-agents-tuning
created: 2026-10-08T17:47:30Z
---

## Test Walkthrough: verifier-agents-tuning

### Test-first record

- `checks/tuning.test.mjs` written before any change: 19 of 23 checks red on missing rubric and reporting rules,
  corpus tests, labels, run 2 report and docs (the 4 green ones are size limits, existing vitest pass and
  `check-corpus`).
- Unit tests of the `debatable` label (`tools/{score,corpus,report}.test.mjs`): 3 red, then green after the
  `lib/` change.
- Documentation check `verification-docs-loop/checks/docs.test.mjs` changed before the docs: red on "reports of
  calibration runs 1 and 2", green after the report and section 7.

### Evidence per criterion

| Criterion | Evidence |
|-----------|----------|
| functional-severity-root-cause#AC-1..AC-4 | `tuning.test.mjs` functional-severity-root-cause tests 1-6 pass |
| functional-severity-root-cause#AC-5 | `verifier-agents-functional-edge` checks 37/37, `verifier-agents-shared-contract` 24/24 |
| refuter-coverage-severity#AC-1, AC-2 | `tuning.test.mjs` refuter tests 1-2 pass |
| refuter-coverage-severity#AC-3 | `verifier-agents-workers` checks 30/31 (the failing one is the branch-local ownership check) |
| calibration-corpus-label-review#AC-1..AC-7 | `tuning.test.mjs` corpus tests 1-8 pass; TS controls pass vitest; Go controls pass `go vet` and `go test -race` (Go 1.22.12, outside the repository); `check-corpus`: 16 fixtures, 0 issues |
| verifier-calibration-rerun#AC-1..AC-3 | `tuning.test.mjs` rerun tests 1-3 pass; report 2026-10-08 states pass^3 not measured |
| verifier-calibration-rerun#AC-4 | `verifier-agents-calibration` checks 19/20 (the failing one is the branch-local ownership check); `validate-outputs` 12 ok, 0 FAIL |
| calibration-results-docs#AC-1..AC-3 | `tuning.test.mjs` docs tests pass; `verification-docs-loop` checks 88/88 |

Root `npm run check`: exit 0 (94 test files, 2049 tests, sync verify).

### Check corrected during the bolt

- `tuning.test.mjs` neutral wording check matched the prefix `aidlc` of `aidlc-gate` as the word "AI"; it now matches
  whole words. The criterion (no agent or model words) is unchanged.

### Known failing checks outside this bolt

- Ownership checks of `verifier-agents-calibration` and `verifier-agents-workers` compare with the topic branch and
  list every path of a later bolt; they apply to their own work branches (acknowledged by the coordinator).
