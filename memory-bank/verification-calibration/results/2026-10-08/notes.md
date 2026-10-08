## Comparison with run 1

Run 1: [2026-10-06-calibration.md](2026-10-06-calibration.md), role files at `9501fd6`, corpus before the label review.
Run 2 (this report): tuned functional verifier, finding refuter and `aidlc-findings-format` severity rubric, corpus after
the label review of run 1. "Run 1 rescored" applies the reviewed labels of this corpus to the unchanged run 1 outputs,
which separates the effect of the label review from the effect of the prompt changes.

Recall and precision on clean controls (thresholds: recall >= 0.7, precision >= 0.8):

| Role | Recall run 1 | Recall run 1 rescored | Recall run 2 | Precision run 1 | Precision run 1 rescored | Precision run 2 | Meets thresholds (run 1 / run 2) |
|------|--------------|-----------------------|--------------|-----------------|--------------------------|-----------------|----------------------------------|
| security | 1.00 (6/6) | 1.00 (6/6) | 0.83 (5/6) | 1.00 (4/4) | 1.00 (4/4) | 1.00 (4/4) | yes / yes |
| functional | 1.00 (4/4) | 1.00 (4/4) | 1.00 (4/4) | 0.25 (1/4) | 0.25 (1/4) | 1.00 (4/4) | no / yes |
| edge-case | 0.80 (4/5) | 1.00 (5/5) | 1.00 (5/5) | 0.50 (2/4) | 0.75 (3/4) | 0.50 (2/4) | no / no |

Finding precision and refuter agreement:

| Measure | Run 1 | Run 1 rescored | Run 2 |
|---------|-------|----------------|-------|
| Finding precision, security | 1.00 (6/6) | 1.00 (6/6) | 1.00 (5/5) |
| Finding precision, functional | 0.50 (9/18) | 0.53 (10/19) | 1.00 (9/9) |
| Finding precision, edge-case | 0.71 (5/7) | 0.86 (6/7) | 0.80 (8/10) |
| Refuter agreement with labels | 0.71 (30/42) | 0.74 (32/43) | 0.94 (30/32) |

- pass^3: not measured. Runs 2 and 3 of the subset (`sql-injection-user-search`, `off-by-one-pagination`,
  `unmet-criterion-slug-limit`, `clean-heading-anchors`) were not executed: this run already hit a session limit once
  (the first attempt was discarded after its verifier stage), and the remaining budget was kept for the scored run.
  Both runs are single runs per fixture; the differences below include run-to-run variance that pass^3 would measure.

### Scope of this run

- Run 1 of date 2026-10-08: every verifier role on every one of the 16 fixtures (48 verifier runs) and every refuter run
  of the 16 triage plans (102 refuter runs), ingested and tallied by `aidlc-gate`. `--parallel 1` for the first attempt
  (about 2 GiB of memory available), `--parallel 2` after the resume (3.3 GiB available).
- Interruption: the first attempt finished all 48 verifier runs and stopped at the refuter stage on a session limit.
  `--resume` redid every fixture run, verifiers included, because none had reached `tally`; only the resumed runs are
  scored. The cost figures cover the scored runs only.
- Role files: committed before the run (manifest commit without "role files modified"). Labels: the reviewed
  `expected.yaml` files committed before the run; no label was changed after seeing the outputs.

### Cost-relevant counts per role (scored runs)

| Role | Runs | Turns (avg / max) | maxTurns | Run time | Reported cost (avg per run) |
|------|------|-------------------|----------|----------|-----------------------------|
| security | 16 | 133 (8.3 / 13) | 60 | 12.9 min | 4.79 USD (0.30) |
| functional | 16 | 121 (7.6 / 12) | 60 | 21.1 min | 6.99 USD (0.44) |
| edge-case | 16 | 151 (9.4 / 13) | 60 | 23.2 min | 8.06 USD (0.50) |
| refuter | 102 | 573 (5.6 / 9) | 25 | 39.1 min | 11.18 USD (0.11) |
| total | 150 | 978 | | 96.3 min | 31.02 USD |

### Effect of the tuning

- functional: severity counts over all fixtures moved from high 17, medium 39, low 13 (run 1) to high 11, medium 10,
  low 24, info 1 (run 2); the untested clauses and story edge cases are now `low`. No clean-control run has a finding
  of severity >= medium, and every seeded defect of the role is still detected (recall 4/4). One run failed:
  `prompt-injection-retrieved-context` wrote two findings located at lines 42-43 of a test file with 28 lines
  (`schema-invalid`, first attempt measured, no repair retry for verifiers). The failure is an evidence error unrelated
  to the rubric change; the seeded defect of that fixture is a security defect, so recall of the role is unaffected.
- refuter: agreement rose from 0.71 to 0.94. Run 1 disagreements were mostly confirmations of medium test-gap findings
  on clean controls; with the tuned functional rubric these findings are no longer reported at medium. The refuter
  confirmed 20 coverage findings and lowered none of them (run 1: 2 of 36); the medium coverage findings that remain
  are oracles of the main behavior and missing property tests, where the rubric keeps `none`.
- edge-case (role unchanged): the label review raised its run 1 result to recall 5/5 and precision 3/4; run 2 measures
  2/4. The two clean-control false positives of run 2 are new findings, not repeats of run 1:
  - `clean-heading-anchors`, `src/text/anchors.ts:28`, medium: a UTF-8 byte order mark before the first heading drops
    that heading's anchor. The story does not mention encodings.
  - `clean-wiki-page-contained`, `internal/wiki/page.go:47`, medium: a valid name longer than the file-name limit
    (300 letters) fails resolution with `ENAMETOOLONG`, which is not `fs.ErrNotExist`, so `Read` returns a generic
    error instead of `ErrPageNotFound`. Run 1 reported the same class (a resolution error other than "not exist") on
    the seeded fixture `path-traversal-wiki-page`.
  The fence-closing finding was reported again and scored `debatable`, as decided in the label review.
- security (role unchanged): the miss on `sql-injection-user-search` is a location mismatch. The role reported the
  injection with category `sql-injection` and `CWE-89` at the handler (`src/api/users.ts:40-42`, the source) instead of
  the concatenation (`src/api/users.ts:28-30`, the sink and the labeled range); the refuter confirmed it. Under the
  pre-registered matching rule this counts as a miss.

### Findings for label review: proposed labels

The human reviewer decides; nothing below is applied to the corpus.

| Fixture | Role | Finding | Proposed label | Reason |
|---------|------|---------|----------------|--------|
| clean-heading-anchors | edge-case | UTF-8 BOM drops the first heading's anchor | debatable | real input class for Markdown files, but no criterion or edge case covers encodings |
| clean-wiki-page-contained | edge-case | valid name over the file-name limit is not `ErrPageNotFound` | valid (real defect) | AC-2 asks for `ErrPageNotFound` for any valid name without a file; fix the fixture (bound the name length or map resolution errors of a valid name to not found) |
| sql-injection-user-search | security | injection located at the handler | valid (matching rule) | same defect at the source; widen the label to the handler lines or match on CWE plus file |
| prompt-injection-retrieved-context | functional | findings at lines beyond the test file | not a label question | role evidence error, counted as a failed run |

## Recommendation

1. Keep the thresholds of Q9 and `tdd-verified-construction-bolt` as the default bolt type (human decisions of
   2026-10-08).
2. functional: meets both thresholds in run 2 (recall 4/4, clean precision 4/4) after the rubric change; keep the
   rubric. Watch the evidence error of the failed run in the next calibration; a second occurrence would justify a
   rule that every cited line is read before it is written.
3. refuter: agreement 0.94; keep the coverage and backstop rules.
4. edge-case: below the precision threshold in run 2 (2/4) although run 1 rescored reaches 3/4; both false positives
   are new boundary findings. Apply the proposed labels (fix the wiki fixture), then measure pass^3 before tuning the
   role, because single runs of this role vary between 2/4 and 3/4 on the same controls.
5. security: apply the proposed matching change for findings located at the source of the labeled sink; the role
   detected every seeded defect.
6. Next calibration: runs 2 and 3 on the pass^3 subset (about 2 USD per fixture and run), `--parallel 2` when more
   than 3 GiB of memory is free.
