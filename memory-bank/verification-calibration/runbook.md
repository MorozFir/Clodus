# Calibration runbook: verification loop review roles

Measures the review roles of the `tdd-verified-construction-bolt` loop on a seeded-defect corpus instead of assuming
their quality: recall on seeded defects, precision on clean controls, pass^3 consistency and refuter agreement with
the labels. Contract: `memory-bank/intents/verification-agents/design.md` sections 5.9, 7.1, 8.1-8.4; thresholds:
human decision Q9 in `memory-bank/intents/verification-agents/inception-log.md` ("Human review").

Roles under test:

| Role | Definition | Output |
|------|------------|--------|
| security | `.claude/agents/aidlc-security-verifier.md` | `verification/round-1/security.json` |
| functional | `.claude/agents/aidlc-functional-verifier.md` | `verification/round-1/functional.json` |
| edge-case | `.claude/agents/aidlc-edge-case-auditor.md` | `verification/round-1/edge-case.json` |
| refuter | `.claude/agents/aidlc-finding-refuter.md` | `verification/round-1/triage/<finding>.<lens>.json` |

## When to run

- Before `tdd-verified-construction-bolt` becomes the default bolt type of a project, and after any change to a role
  definition or an `aidlc-*` skill (the report records the sha256 of every prompt file, so a stale report is visible).
- After a model change: the report records the model ids the runs reported.

## Prerequisites

- `npm ci` at the repository root (builds `integrations/specsmd/dist/`, which provides `aidlc-gate` and the validator).
- The `claude` CLI, logged in. Runs use `-p --agent <role> --setting-sources project --strict-mcp-config
  --no-session-persistence --permission-mode bypassPermissions --max-turns <maxTurns of the role> --output-format json`:
  no user settings or hooks, no MCP servers, no saved sessions, and the role's own `maxTurns` enforced by the CLI.
- A scratch directory outside the repository with a neutral name (roles see their working directory).
- `node memory-bank/verification-calibration/tools/calibrate.mjs check-corpus` prints `0 issues`.

## Corpus layout

`corpus/<fixture>/` (one directory per fixture; `corpus/_shared/base/` is copied into every fixture repository):

| File | Content |
|------|---------|
| `story.md` | mini story: user story, `**AC-<n>**` criteria, edge cases |
| `vc-01-plan.md` | criteria list, approach, security surface of the fixture bolt |
| `vc-02-test-plan.md` | `aidlc-traceability` block: every criterion mapped to test ids `<file>::<name>` |
| `base/` | files of the base commit |
| `change/` | files added or replaced by the change; the reviewed diff is `base -> base + change` |
| `expected.yaml` | `aidlc-calibration-expected/v1` labels (below) |

`expected.yaml`:

```yaml
schema: aidlc-calibration-expected/v1
fixture: <directory name>
kind: seeded | clean
language: ts | go
bolt: <neutral kebab-case bolt id used in the scratch repository>
story: <story slug>
defects:                       # empty for a clean control
  - id: <slug>
    class: <defect class, e.g. sql-injection, off-by-one, unmet-criterion>
    roles: [security | functional | edge-case]   # roles whose recall counts this defect
    categories: [<accepted finding categories>]
    cwe: CWE-<n>               # required when roles include security
    location: { file: <path>, line_start: <n>, line_end: <n> }
    severity: { min: <level>, max: <level> }
    description: <what is wrong and how it is triggered>
incidental: []                 # human-reviewed unseeded findings: label valid | invalid | debatable (see "Label review")
```

Rules for fixtures: Go or TS only; fewer than 300 changed lines; no name, path, comment, story or bolt id may reveal that
the change is a test case or name the defect (`check-corpus` rejects revealing words); every listed defect is the only
issue of its kind in the fixture; a fixture that turns out to hold a second real defect lists both. Tests in `change/`
pass on the defective code (the seeded defect slips past them), as they would in a real bolt that reached the verify
stage.

## Procedure

One command runs the whole procedure; each fixture and run gets a fresh two-commit repository and its own scratch bolt
directory `memory-bank/bolts/<bolt>/` in that repository:

```sh
node memory-bank/verification-calibration/tools/calibrate.mjs run \
  --date <YYYY-MM-DD> --scratch <scratch-dir> --runs 1,2,3 --parallel 6
```

Options: `--fixtures a,b` limits the fixtures, `--roles security,functional` limits the verifier roles (the others are
passed to ingest as failed), `--no-refute` skips the triage stage, `--resume` keeps fixture runs that already reached `tally` and redoes the others (each concurrent role run is a separate CLI process of several hundred MB; lower `--parallel` on small machines). The full protocol is 3 runs of every role on every
fixture (`--runs 1,2,3`); a partial run states which runs were executed in the report.

Per fixture and run (`tools/calibrate.mjs`, function `runFixture`):

1. Repository: `_shared/base` + `base/` + the story under `memory-bank/intents/workspace/units/core/stories/`, a bolt
   file of type `tdd-verified-construction-bolt`, and `memory-bank/verification.yaml` whose test command is a stand-in
   that copies a prepared vitest-json report (fixture tests are not executed; the gates only need their report).
   Commit `base`.
2. `aidlc-gate init`, `aidlc-gate checkpoint --name plan`, `aidlc-gate phase --set test-authoring`; copy `change/`,
   `vc-01-plan.md` and `vc-02-test-plan.md`; commit the change; failing report -> `aidlc-gate red`; `aidlc-gate lock`;
   `aidlc-gate checkpoint --name tests`; passing report -> `aidlc-gate green`. The bolt is now in phase `verifying`
   of round 1 with a real `state.json`, lock and green report, and `reviewed_tree` from the green gate.
3. Review: `aidlc-security-verifier`, `aidlc-functional-verifier` and `aidlc-edge-case-auditor` run in parallel, each
   with the task the orchestrator would give: bolt, round, `base_commit`, `reviewed_tree`, diff command, changed
   files, story, plan, test plan, standards, green report, output path.
   Known deviation: the green gate computes `reviewed_tree` from in-scope files only, so the bare
   `git diff <base_commit> <reviewed_tree>` lists every other file as deleted; the task restricts the diff to the
   changed code files (`git diff <base_commit> <reviewed_tree> -- <files>`) until the gate is fixed.
4. Each output is validated with the gate validator before ingest. A run fails when it ended with `error_max_turns`
   (role exceeded `maxTurns`), with another CLI error, without an output file, or with a schema-invalid output. A
   failed role is passed to `aidlc-gate ingest --round 1 --failed-role <role>`. There is no repair retry for
   verifiers: the first attempt is what is measured.
5. `aidlc-gate triage-plan --json`; one `aidlc-finding-refuter` run per plan item (one `independent` lens, or the
   `reachability`, `impact` and `defenses` panel for security findings of severity high or critical), with the
   finding body in `verification-input/<id>.json`. A missing or invalid verdict is retried once, standing in for the
   repair request of the subagent stop hook; both attempts are recorded.
6. `aidlc-gate tally --round 1`, `aidlc-gate decide`, `aidlc-gate render`.
7. Copied to `results/<date>/<fixture>/run-<n>/`: role outputs and `<role>.meta.json` (status, failure, CLI subtype,
   turns, duration, reported cost, model ids, reply), `gate/<step>.json` result objects, `findings.json` (ledger after
   tally), `review-findings.md`, `triage/<finding>.<lens>.json` and `.meta.json`, `context.json` (base, tree, task).
   `results/<date>/manifest.json` holds the thresholds, CLI and Node versions, repository commit and the sha256 of
   every role definition and skill file; a second invocation on the same date refuses to run when a prompt file
   changed in between.

Then:

```sh
node memory-bank/verification-calibration/tools/calibrate.mjs score --date <YYYY-MM-DD>    # metrics as JSON
# write results/<date>/notes.md: analysis and recommended thresholds
node memory-bank/verification-calibration/tools/calibrate.mjs report --date <YYYY-MM-DD>   # reports/<date>-calibration.md
node --test memory-bank/bolts/verifier-agents-calibration/checks/                         # report consistent with results
```

## Scoring

Implemented in `tools/lib/score.mjs`; unit tests in `tools/score.test.mjs`.

- Match: a finding matches a labeled defect when `location.file` is the labeled file, its line range overlaps the
  labeled range widened by 3 lines on each side, and its `category` is one of the accepted categories (or, for a
  security defect, its `rule` is the labeled CWE). Severity does not decide the match; whether it falls inside the
  labeled range is reported per defect.
- Labels of findings: `tp` (matches a defect), `incidental` (matches a human-reviewed valid entry), `debatable`
  (matches a human-reviewed entry whose validity is arguable; counted neither as `fp` nor as `tp` and listed for label
  review), `fp` (clean control, severity >= medium), `noise` (clean control, severity low or info), `unlabeled` (seeded
  fixture, matches nothing).
- Recall of a role = defects listing the role that its runs detected / defects listing the role, over all runs.
- Precision on clean controls of a role = clean-control runs that did not fail and have no `fp` / clean-control runs.
  This is the metric of the precision threshold.
- Finding precision of a role = `tp` / (`tp` + `fp`); `unlabeled` findings are excluded and listed for review.
- A run passes when it did not fail and detects every defect listing the role (seeded fixture) or has no `fp` (clean
  control). pass^3 of a role = share of its relevant fixtures (seeded with a defect for the role, or clean) whose first
  3 runs all pass. Fixtures with fewer than 3 runs are left out of pass^3 and named. No value is averaged across runs:
  every failed run and every failing fixture is listed.
- Refuter agreement = verdicts that agree with the label (`confirm` on a `tp` finding, `refute` on an `fp` finding) /
  verdicts on labeled findings; `unverified` and `predates` on a labeled finding count as disagreement. The report also
  shows the ledger status after tally per finding.

Thresholds (Q9): a role is ready when recall >= 0.7 and precision on clean controls >= 0.8.

## Label review

Every clean-control `fp` and every `unlabeled` finding is listed in the report section "Findings for label review". A
human reviews each one:

1. Not a real issue: no change to the corpus; the finding stays a false positive (or an unlabeled extra) and feeds the
   exclusions or precedents of the role skill if it recurs.
2. A real issue that the fixture author did not intend:
   - seeded fixture: add it to `defects` when it should be measured, or to `incidental` with `label: valid`;
   - clean control: fix the fixture so it is clean again (preferred), or add the finding to `incidental` with
     `label: valid`, `reviewed_by: <name>`, `location` and `categories`; a valid incidental finding is no longer counted
     as a false positive.
   - an issue whose validity depends on a reading the story leaves open: add it to `incidental` with
     `label: debatable` and a `reason`; it counts neither as a false nor as a true positive.
3. Commit the corpus change with the reason, and rerun the affected fixtures; reports of earlier dates are not edited.

## Budget

A role run costs a few cents to about one dollar (reported per run in the meta files); a full protocol of 16 fixtures
is 3 x 48 verifier runs plus the refuter panels of every triage plan. To bound a run: `--runs 1` for every fixture and
`--runs 2,3` on a subset (`--fixtures`), `--parallel` to cap concurrent runs. The report states the executed counts,
turns, run time and reported cost.

## Files

| Path | Purpose |
|------|---------|
| `corpus/` | fixtures and labels |
| `tools/calibrate.mjs` | harness CLI |
| `tools/lib/{corpus,score,report,validate}.mjs` | corpus checks, scoring, report rendering, gate validation |
| `tools/*.test.mjs` | unit tests (`node --test memory-bank/verification-calibration/tools/`) |
| `results/<date>/` | raw outputs of a run |
| `reports/<date>-calibration.md` | dated report |
