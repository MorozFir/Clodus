---
stage: plan
bolt: verifier-agents-calibration
created: 2026-10-06T03:12:19Z
---

## Implementation Plan: verifier-agents

### Objective

Measure the review roles of the verification loop instead of assuming their quality: build a seeded-defect corpus
with clean controls and expected findings (story `seeded-defect-corpus`), a runbook and harness that run every
verifier role on every fixture through the real `aidlc-gate` round commands, and a first dated calibration report
per role (story `verifier-calibration-run`). Contract: `memory-bank/intents/verification-agents/design.md` sections
5.2, 5.6, 5.9, 7.1, 8.1-8.4; human decision Q9 (inception-log "Human review"): recall >= 0.7 on seeded defects,
precision >= 0.8 on clean controls.

### Deliverables

All under `memory-bank/verification-calibration/` (owned path) unless stated otherwise.

- `corpus/<fixture>/` — 16 fixtures (12 seeded, 4 clean controls), each with:
  - `story.md` — mini story: user story, acceptance criteria `AC-<n>`, edge cases table.
  - `vc-01-plan.md` — criteria list of the fixture bolt (what the functional role reads).
  - `vc-02-test-plan.md` — `aidlc-traceability` block mapping every criterion to tests (what the gate reads).
  - `base/` — files of the base commit; `change/` — files added or replaced by the change (the diff is
    `base -> base + change`).
  - `expected.yaml` (`aidlc-calibration-expected/v1`) — `kind: seeded|clean`, `language: ts|go`, `bolt` (neutral
    scratch bolt id), `story` slug, and per seeded defect: `id`, `roles` (expected role), `categories` (accepted
    categories), `cwe` (security), `location` (`file`, `line_start`, `line_end`), `severity` (`min`, `max`),
    `description`. Clean controls have `defects: []`.
  - Seeded classes: SQL injection, command injection, path traversal, missing authorization, prompt injection via
    retrieved content, off-by-one, unhandled error path, silent fallback, unmet criterion, tautological test, race,
    and one fixture with two defects (path traversal + unhandled empty name) for the "two defects" edge case.
  - Clean controls: siblings of seeded patterns done right (contained path, parameterized query) plus two
    independent clean changes (heading anchors, retry with backoff).
  - Constraints: Go or TS only, < 300 changed lines, no hints in names, paths, comments or bolt ids; comments
    bilingual (EN, RU) like project code.
- `corpus/_shared/base/` — files every fixture repository gets in its base commit: compact
  `memory-bank/standards/coding-standards.md` for fixtures.
- `tools/lib/corpus.mjs` — load and check fixtures (structure, `expected.yaml` fields, changed-line count via
  `git diff --no-index --numstat`, languages).
- `tools/lib/score.mjs` — pure scoring: match findings to expected defects, per-run outcome, per-role metrics,
  pass^k, refuter agreement.
- `tools/lib/report.mjs` — render the dated Markdown report from the scored results and run metadata.
- `tools/lib/validate.mjs` — wraps the gate validator (`integrations/specsmd/dist/gate/ledger/validate.js`) for the
  examples of `aidlc-findings-format` and the dry-run outputs of earlier bolts.
- `tools/calibrate.mjs` — CLI: `check-corpus`, `prepare`, `review`, `ingest`, `refute`, `run` (the whole pipeline
  with a parallelism cap), `score`, `report`, `validate-outputs`.
- `tools/*.test.mjs` — unit tests of the libraries (`node --test`), written before the libraries.
- `runbook.md` — prerequisites, the per-fixture procedure (3 runs per role per fixture), the gate commands, scoring
  rules, budget controls, how to label an unseeded valid finding and update the corpus.
- `results/<YYYY-MM-DD>/` — raw outputs of the run: per fixture and run the role reports, run metadata (turns,
  duration, cost, subtype, model ids), gate result objects, ledger after tally, refuter verdicts.
- `reports/<YYYY-MM-DD>-calibration.md` — first report: per role recall on seeded defects, precision on clean
  controls, pass^3 consistency, refuter agreement with labels, failures (`maxTurns`, schema-invalid), model versions
  and sha256 of every role definition and skill file, recommended thresholds.
- `memory-bank/bolts/verifier-agents-calibration/checks/calibration.test.mjs` — acceptance checks of both stories.
- `.claude/THIRD_PARTY_NOTICES.md` (one change, coordinator note 2) — "Adapted files" rows still `planned` switched
  to the actual state after checking the license header of each adapted file.

### Dependencies

- Role definitions and skills (bolts `verifier-agents-security`, `-functional-edge`, `-workers`, `-shared-contract`,
  complete on this branch).
- `aidlc-gate` from bolt `verification-gates-loop-control` (`init`, `checkpoint`, `phase`, `red`, `lock`, `green`,
  `ingest`, `triage-plan`, `tally`, `decide`), built to `integrations/specsmd/dist/` by `npm ci` / `npm run build`.
- `claude` CLI 2.1.290 for headless role runs: `-p --agent <role> --setting-sources project --strict-mcp-config
  --no-session-persistence --permission-mode bypassPermissions --max-turns <role maxTurns> --output-format json`.
  `--max-turns` is passed explicitly so that a role exceeding its `maxTurns` ends with `subtype: error_max_turns`,
  which the harness records as a failure.
- `yaml` (already a dependency of the workspace) for `expected.yaml`.

### Technical Approach

Scratch repository per fixture and run (outside the repository, in a scratch directory given on the command line):

1. Copy `_shared/base` and `<fixture>/base`, the story to
   `memory-bank/intents/calibration/units/fixtures/stories/<story>.md`, a bolt file with
   `type: tdd-verified-construction-bolt`, `memory-bank/verification.yaml` with one profile (`production_globs`
   `src/**/*.ts`, `**/*.go`; `test_globs` `**/*.test.ts`, `**/*_test.go`; test command = a fake test tool that
   copies a prepared vitest-json report) and `tools/fake-test.mjs`; commit `base`.
2. `aidlc-gate init`, `checkpoint --name plan`, `phase --set test-authoring`; copy `change/`, `vc-01-plan.md`,
   `vc-02-test-plan.md`; commit `change`; prepare a failing report for every traceability test; `red`; `lock`;
   `checkpoint --name tests`; prepare a passing report; `green` -> phase `verifying`, round 1, `reviewed_tree`.
   The fixture tests are not executed: the gate drive only establishes a real `state.json`, lock and green report,
   so that `ingest` and `tally` run unchanged.
3. Review: each verifier role runs headless with a task naming bolt, round, `base_commit`, `reviewed_tree`, the
   diff command, changed files, story, plan, test plan, standards, green report and its output path. Workaround
   (reported to the coordinator; fixed at the source by the wiring bolt): the green gate computes `reviewed_tree`
   from in-scope files only, so the task gives `git diff <base_commit> <reviewed_tree> -- <changed code files>`
   instead of the bare diff, which would list every out-of-scope file as deleted.
4. `aidlc-gate ingest --round 1` (a schema-invalid or missing role output is recorded, then the role is passed with
   `--failed-role` so the round can continue), `triage-plan --json`, one headless `aidlc-finding-refuter` per plan
   item, `tally --round 1`, `decide`. Ledger, verdicts and result objects are copied to `results/<date>/`.

Scoring (`tools/lib/score.mjs`):

- Match: a finding matches an expected defect when `location.file` is equal, the line ranges overlap after widening
  the expected range by 3 lines on each side, and `category` is in the accepted list (or, for security, `rule`
  equals the expected CWE). Severity inside `[min, max]` is reported separately and does not decide the match.
- A run of a role fails when the output is missing or schema-invalid, or the run ended with `error_max_turns` or
  another error; a failed run detects nothing.
- Recall (per role) = matched expected defects of that role / expected defects of that role, over all seeded runs.
- Precision on clean controls (per role) = clean-control runs without a false positive / clean-control runs; a
  false positive is any finding of severity `>= medium` on a clean control (low/info counted as noise). This is the
  metric the human threshold (>= 0.8) applies to. Finding-level precision TP / (TP + FP) is reported as well;
  unmatched findings on seeded fixtures are listed as unlabeled for human review and excluded from it.
- pass^k (per role, per fixture): a run passes when it did not fail and either detects every expected defect of the
  role (seeded) or has no false positive (clean); pass^k = share of fixtures where all k runs pass. No averaging
  across runs hides a failure: every failing run is listed.
- Refuter agreement = verdicts consistent with the label (`confirm` on a matched finding, `refute` on a false
  positive) / labeled verdicts; `unverified` and `predates` count as disagreement and are listed; the tallied ledger
  status is compared with the label as well.

Budget (coordinator note 4): one run per role per fixture (48 verifier runs) plus the refuter runs of the triage
plans; pass^3 (two extra runs) on a subset of fixtures chosen to cover every role and both kinds; run counts,
turns, duration and cost are recorded in the report. The runbook specifies the full protocol (3 runs on every
fixture); the report states which part was executed.

Validation of role outputs (coordinator note 3): the examples of `aidlc-findings-format` and the dry-run outputs of
`memory-bank/bolts/verifier-agents-*/dry-run/` are validated with the gate validator. Finding during planning:
`attack: null` (required by the skill for non-security roles) was rejected by the gate; fixed in the gate with
coordinator approval (commit `fix(verification-gates): accept attack null in aidlc-findings/v1 reports`), after
which all examples and dry-run outputs validate.

Test-first: the acceptance checks and the unit tests of the libraries are written at the end of this stage and run
red before any library, fixture or document exists.

### Acceptance Criteria

- [ ] `corpus/` lists >= 10 seeded fixtures covering SQL/command injection, path traversal, missing authorization,
  prompt injection via retrieved content, off-by-one, unhandled error path, silent fallback, unmet criterion,
  tautological test, race, and >= 3 clean controls (seeded-defect-corpus AC-1).
- [ ] Every fixture has a mini story with criteria, base and changed state, and `expected.yaml` with role,
  category, location and severity range (AC-2); the two-defect fixture lists both defects (EC-1).
- [ ] Every fixture is Go or TS with < 300 changed lines (AC-3).
- [ ] The runbook prescribes 3 runs per role per fixture with ingest and tally by `aidlc-gate` into a scratch bolt
  directory (verifier-calibration-run AC-1).
- [ ] The report gives per role recall, precision on clean controls, pass^3 and refuter agreement (AC-2), records
  `maxTurns` overruns as failures (EC-1) and does not average away failing runs (EC-2).
- [ ] The report is saved as `reports/<YYYY-MM-DD>-calibration.md` with model versions and prompt file hashes (AC-3).
- [ ] A clean control with a valid unseeded finding is flagged for human label review in the report and the
  runbook describes the corpus update (seeded-defect-corpus EC-2).
- [ ] Examples and dry-run outputs of all roles validate with the gate validator; `npm run check` passes.
