---
stage: plan
bolt: verifier-agents-tuning
created: 2026-10-08T15:40:00Z
---

## Implementation Plan: verifier-agents-tuning

### Objective

Lower the false-positive rate of the functional verifier on clean controls without losing recall, make the finding
refuter grade coverage findings and check backstop arguments, apply the accepted labels of calibration run 1 to the
corpus, measure the result in calibration run 2 and publish both runs in the roles reference.

Inputs: `memory-bank/verification-calibration/reports/2026-10-06-calibration.md` (Results, Findings for label review,
Recommendation) and the role assessment of the final review of the intent, round 1. Human decisions: thresholds stay
recall >= 0.7 and precision >= 0.8 on clean controls; `tdd-verified-construction-bolt` stays the default; tune now.

### Deliverables

| Story | Change |
|-------|--------|
| functional-severity-root-cause | `aidlc-functional-verifier.md`: `<severity_rubric>` coverage rule (untested clause with observed main behavior -> `low`; `medium` only for an oracle that lets the main behavior regress and a missing property test of an invariant criterion); `<reporting_rules>` one finding per root cause listing every criterion reference, scope and completion questions as `needs_decision`; one example. `aidlc-findings-format/SKILL.md`: coverage findings paragraph in the severity rubric |
| refuter-coverage-severity | `aidlc-finding-refuter.md`: `<severity_rubric>` applies the coverage rule through `severity_adjustment`; `<reporting_rules>` backstop rule with the test-lock example (locked test files only, not `verification/state.json` or `verification/findings.json`) |
| calibration-corpus-label-review | tests added to `clean-heading-anchors` (tab, `-`), `clean-parameterized-search` (untrimmed text, literal 20, property test of AC-2), `clean-retry-backoff` (distinct errors per attempt, large max delay); `clean-wiki-page-contained` `Store.Read` with absolute root and separator-independent containment plus a relative-root test; `race-lazy-cache` label widened to `cache.go:3-35`; `incidental` label `debatable` for the fence-closing finding, supported in `tools/lib/corpus.mjs` and `tools/lib/score.mjs` (fp/tp neither) and listed in the label review section of the report |
| verifier-calibration-rerun | run of all 16 fixtures with the committed role files; `results/<date>/notes.md` with the comparison to run 1; `reports/<date>-calibration.md`; pass^3 subset only if budget allows |
| calibration-results-docs | calibration section of `docs/{en,ru}/verification/roles.md`; calibration test of `verification-docs-loop/checks/docs.test.mjs` asserts both report links and values (coordinator-approved) |

The edge-case auditor and the taxonomy skill are owned but not changed: run 1 shows its clean-control findings were a
real defect of the fixture and one arguable boundary, so the corpus is fixed first (report recommendation 4).

### Test-first order

1. `memory-bank/bolts/verifier-agents-tuning/checks/tuning.test.mjs`: acceptance checks of every criterion of the five
   stories (role and skill text rules, corpus content, label review scoring, report and docs). Run red: every check of
   a not yet delivered change fails for the missing rule, test, label or report.
2. Unit tests of the `debatable` label in `tools/score.test.mjs`, `tools/corpus.test.mjs`, `tools/report.test.mjs`;
   observed failing before `lib/` changes.
3. Role definitions and skill changed until the role checks pass; existing role checks of the shared-contract,
   functional-edge, workers and calibration bolts rerun.
4. Corpus and library changes until corpus and label checks pass; `check-corpus` 0 issues.
5. Commit role files and corpus, then calibration run 2 (`--parallel 2` if more than 3 GiB free, else 1), report,
   docs, docs check change; report and docs checks pass.

### Acceptance checks per criterion

| Criterion | Check |
|-----------|-------|
| functional-severity-root-cause#AC-1, AC-2 | rubric items in `<severity_rubric>` of the role and in the skill severity section |
| functional-severity-root-cause#AC-3, AC-4 | reporting rules items: root cause, all criterion references, `needs_decision`, scope or completion |
| functional-severity-root-cause#AC-5 | `verifier-agents-functional-edge` and `verifier-agents-shared-contract` checks rerun |
| refuter-coverage-severity#AC-1 | coverage categories, `lower-one`, `low`, main behavior in the refuter rubric |
| refuter-coverage-severity#AC-2 | backstop item naming the lock, test files, `state.json` and `findings.json` |
| refuter-coverage-severity#AC-3 | `verifier-agents-workers` checks rerun |
| calibration-corpus-label-review#AC-1..AC-7 | fixture file contents, `expected.yaml` labels, scoring of a debatable finding, `check-corpus` |
| verifier-calibration-rerun#AC-1..AC-4 | results directory of the new date complete, report sections, `verifier-agents-calibration` checks |
| calibration-results-docs#AC-1..AC-3 | section text in both languages, `verification-docs-loop` checks |

### Dependencies

- Built gate (`integrations/specsmd/dist/`) for ingest/tally and the validator; the `claude` CLI for the run.
- No new packages.

### Risks

- Budget and usage limits during the run: the harness stops and resumes; the report states what was executed.
- Run-to-run variance: run 2 is a single run per fixture; pass^3 on the subset only if budget allows.
