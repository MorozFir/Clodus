---
stage: implement
bolt: verifier-agents-calibration
created: 2026-10-06T05:00:00Z
---

## Implementation Walkthrough: verifier-agents

### Summary

The bolt adds a seeded-defect corpus of 16 fixtures, a harness that runs the verifier and refuter roles headless on
every fixture through the real `aidlc-gate` round commands, scoring and report libraries, a runbook, the first dated
report, an updated notices register, and one coordinator-approved fix in the gate validator.

### Structure Overview

All bolt deliverables live under `memory-bank/verification-calibration/`: `corpus/` (data), `tools/` (harness, libraries,
unit tests), `runbook.md`, `results/<date>/` (raw outputs) and `reports/<date>-calibration.md`. Fixtures are data: they
are not compiled by the main build and are materialized into scratch repositories outside the working tree.

### Completed Work

- [x] `corpus/_shared/base/memory-bank/standards/{coding-standards,system-architecture}.md` - compact standards and
  security patterns every fixture repository gets, so standards checks of the roles have a rule to quote.
- [x] `corpus/<fixture>/` x 16 - 12 seeded fixtures (SQL injection, command injection, path traversal, missing
  authorization, prompt injection via retrieved content, off-by-one, unhandled error path, silent fallback, unmet
  criterion, tautological test, race, and a fixture with a path traversal and an off-by-one) and 4 clean controls
  (contained wiki path, parameterized LIKE search, heading anchors, retry with backoff). 38-169 changed lines each.
- [x] `tools/lib/corpus.mjs` - loader and fixture checks.
- [x] `tools/lib/score.mjs` - matching, labels, run outcome, recall, precision on clean controls, finding precision,
  pass^k, refuter agreement.
- [x] `tools/lib/report.mjs` - report input from a results directory, summary rows, Markdown rendering.
- [x] `tools/lib/validate.mjs` - validation of role outputs with the built gate validator.
- [x] `tools/calibrate.mjs` - CLI `check-corpus`, `validate-outputs`, `run`, `score`, `report`.
- [x] `runbook.md` - procedure, scoring, label review, budget.
- [x] `results/2026-10-06/` and `reports/2026-10-06-calibration.md` - run 1 on all fixtures, first dated report.
- [x] `.claude/THIRD_PARTY_NOTICES.md` - "Adapted files" register switched from `planned` to one `adapted` row per
  file with a license header (coordinator note 2).
- [x] `integrations/specsmd/src/gate/ledger/validate.ts`, `src/schema/findings.schema.json`,
  `src/gate/ledger/validate.test.ts` - `attack: null` accepted for non-security findings (coordinator decision,
  option A; non-owned paths recorded in the unit construction log).

### Key Decisions

- **Real gate, stand-in tests**: each fixture repository is driven through `init`, `checkpoint`, `phase`, `red`,
  `lock`, `green` with a test command that copies a prepared vitest-json report. The roles therefore see a real
  `state.json`, lock and green report, and `ingest`/`tally` run unchanged; the fixture tests themselves were run once
  with vitest during authoring (TS fixtures, all passing on the defective code). No Go toolchain is installed, so the
  Go fixtures were reviewed by hand.
- **Neutral names**: bolt ids, story slugs, the story directory (`memory-bank/intents/workspace/...`) and the scratch
  directory name carry no hint of the seeded defect; `check-corpus` rejects revealing words in visible files.
- **Diff workaround**: the green gate's `reviewed_tree` holds in-scope files only, so the task restricts the diff
  command to the changed code files. Reported to the coordinator; the wiring bolt fixes it at the source.
- **Failures are results**: a role that hits `--max-turns` (its own `maxTurns`), errors, writes nothing or writes a
  schema-invalid file is a failed run that detects nothing; verifiers get no repair retry, refuters get one retry
  standing in for the subagent stop hook.
- **Precision on clean controls** is a run-level metric (clean-control runs without a finding of severity >= medium),
  the metric the human threshold applies to; finding-level precision is reported next to it.
- **Defect roles**: a defect lists every role whose charter covers it (e.g. the pagination off-by-one is an edge-case
  boundary and an unmet AC-2), so recall is not penalized for the role boundary, and every role has at least three
  seeded defects.
- **Validation finding**: the gate rejected `attack: null`, which the findings format requires for non-security roles;
  every functional and edge-case report would have failed ingest. Fixed in the gate (option A) before the calibration.

### Deviations from Plan

- Two accidental second defects found while authoring were removed rather than labeled: the zero-length vector
  fallback in `silent-fallback-embedding` (replaced by an explicit length check) and unescaped HTML in the base
  renderer of `race-lazy-cache` (escaped).
- The smoke run of the harness wrote `results/2000-01-01/`, which could not be deleted in this session; it is not
  committed.
- pass^3 not run: the human (through the coordinator) limited the calibration to run 1 with `--parallel 1` after the
  first attempt (`--parallel 6`) was stopped for low host memory. The report states it.
- Run interruptions (session limit, transient `API Error: 403`, weekly usage limit) led to two harness additions:
  `--resume` (keep complete fixture runs, redo the others) and an infrastructure stop that ends an invocation at the
  first limit or API error, so such a reply is never scored as a role result. Only complete fixture runs are scored.

### Dependencies Added

None. `yaml` is already a workspace dependency; the harness uses the built `integrations/specsmd/dist/`.

### Developer Notes

- `calibrate.mjs run` refuses to add runs to a date whose role or skill hashes differ from its manifest, so one report
  never mixes prompt versions.
- Test ids in `vc-02-test-plan.md` are `<file>::<describe> > <test>`; the stand-in report splits names on ` > `.
