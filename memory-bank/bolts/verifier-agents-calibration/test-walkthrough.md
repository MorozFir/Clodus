---
stage: test
bolt: verifier-agents-calibration
created: 2026-10-08T13:40:00Z
---

## Test Walkthrough: verifier-agents

### Summary

- **Acceptance checks**: 20/20 pass (`node --test memory-bank/bolts/verifier-agents-calibration/checks/`)
- **Unit tests of the harness libraries**: 50/50 pass (`node --test memory-bank/verification-calibration/tools/`)
- **Project check**: `npm run check` exit 0 (65 test files, 1238 tests, `aidlc-sync verify` drift 0), including the
  gate validator change (3 new cases in `validate.test.ts`, 2 schema parity cases)
- **Corpus**: `calibrate.mjs check-corpus` -> 16 fixtures (12 seeded, 4 clean), 0 issues
- **Role outputs**: `calibrate.mjs validate-outputs` -> 12/12 ok (6 findings-format examples as marked, 6 dry-run
  outputs of earlier bolts); all 48 verifier outputs and 121 verdicts of the calibration run validate
- **Sensitivity run**: 6/6 injected defects caught by the acceptance checks
- **Fixture tests**: all 10 TS fixtures pass under vitest on the defective code (as designed); Go fixtures reviewed by
  hand (no Go toolchain on the host)

### Acceptance criteria -> evidence

| Story / criterion | Evidence |
|-------------------|----------|
| seeded-defect-corpus AC-1 (>= 10 seeded incl. 11 classes, >= 3 clean) | check "AC-1: at least 10 seeded fixtures covering the required classes and at least 3 clean controls"; 12 seeded, 4 clean |
| seeded-defect-corpus AC-2 (story, base, change, expected.yaml with role, category, location, severity) | checks "AC-2, AC-3: every fixture has story, base, change and expected.yaml ..." and "AC-2: every seeded defect names role, category, location and severity range"; unit tests `corpus.test.mjs` |
| seeded-defect-corpus AC-3 (< 300 changed lines, Go or TS) | same check; 38-169 changed lines per fixture |
| seeded-defect-corpus EC-1 (two defects listed) | check "EC-1: a fixture with two defects lists both"; `two-defects-upload-store` (security + edge-case/functional) |
| seeded-defect-corpus EC-2 (unseeded valid finding reviewed, corpus updated) | check "EC-2: the runbook describes the label review"; report section "Findings for label review" and the proposed labels in the analysis |
| verifier-calibration-run AC-1 (runbook: 3 runs per role, ingest and tally by aidlc-gate in a scratch bolt) | checks "AC-1: the runbook prescribes 3 runs ..." and "AC-1: every role ran on every fixture and every output went through aidlc-gate ingest and tally" |
| verifier-calibration-run AC-2 (recall, precision on clean controls, pass^3, refuter agreement) | check "AC-2: the summary ... recomputed from the results" (report rows equal a fresh scoring of `results/2026-10-06/`); pass^3 shown as `n/a (0/0)` because runs 2-3 were not executed (human decision) |
| verifier-calibration-run AC-3 (dated report with model versions and prompt hashes) | checks "AC-3: the report is stored as reports/<YYYY-MM-DD>-calibration.md ..." and "AC-3: the prompt hashes in the report are the hashes recorded in the results manifest"; `reports/2026-10-06-calibration.md`, model `claude-opus-5-5` |
| verifier-calibration-run EC-1 (maxTurns overrun is a failure) | unit test "treats a run that hit maxTurns or wrote an invalid file as a failure that detects nothing"; harness passes `--max-turns <maxTurns>`; no overrun occurred (max 14/60 turns verifiers, 9/25 refuter) |
| verifier-calibration-run EC-2 (no averaging that hides failures) | unit tests "passes a fixture only when every one of its k runs passes", "lists every failed run individually"; check "EC-1, EC-2: the report lists every failed run" |
| coordinator note 2 (notices) | checks "no Adapted files row is still planned", "every file listed as adapted carries the license header", "every file with an Adapted from header is listed as adapted" |
| coordinator note 3 (gate validation of examples and dry runs) | checks "every example of aidlc-findings-format validates as marked", "every dry-run output of the verifier-agents bolts validates", "every role output of the calibration run that the gate ingested validates" |

### Calibration result (first report)

| Role | Recall | Precision (clean controls) | Meets Q9 thresholds |
|------|--------|----------------------------|---------------------|
| security | 1.00 (6/6) | 1.00 (4/4) | yes |
| functional | 1.00 (4/4) | 0.25 (1/4) | no |
| edge-case | 0.80 (4/5) | 0.50 (2/4) | no |

Refuter agreement 0.71 (30/42). Cost of the scored runs: 169 runs, 1086 turns, 100.6 min, 31.99 USD.

### Sensitivity run

Each change was applied to the working tree, the acceptance checks were run, and the file was restored:

| Injected defect | Failing checks |
|-----------------|----------------|
| expected location beyond the end of the file | 1 |
| report summary value changed | 1 |
| notices row back to `planned` | 2 |
| revealing word in a fixture file | 1 |
| runbook no longer names `aidlc-gate tally` | 1 |
| a run marked failed but not listed in the report | 2 |

### Checks of other bolts on this branch

- `verifier-agents-functional-edge`, `-security`, `-shared-contract`, `specsmd-vendoring-patch-set`: all pass (the
  skill-level rows of the notices register were kept with status `partial` for the functional-edge check).
- `verifier-agents-workers` (1 failing) and `verified-bolt-type-definition` (2 failing): their ownership checks diff the
  current branch against the topic branch and fail on any path another bolt changes (here
  `.claude/THIRD_PARTY_NOTICES.md` and this bolt's paths); `verified-bolt-type-definition` also failed 1 such check
  before this bolt started. These checks are owned by those bolts and are not changed here.

### Issues Found

- Gate validator rejected `attack: null` required by the findings format (fixed, coordinator option A).
- `reviewed_tree` holds in-scope files only, so the bare diff instruction of the roles lists other files as deleted
  (reported; workaround in the harness).
- Matching by location and category can credit an unrelated finding on the labeled line (one case, refuted by the
  refuter; recorded in the report).

### Notes

The smoke run directory `memory-bank/verification-calibration/results/2000-01-01/` is untracked and not part of the
bolt; it could not be removed from this session.
