---
stage: report
bolt: model-config-schema
created: 2026-10-14T16:10:00Z
---

# Verification Report - model-config

Written from `aidlc-gate report --bolt model-config-schema --json`; the detailed finding list is in
`review-findings.md`, rendered by the gate.

## Summary

- **Bolt**: model-config-schema
- **Base commit**: 373ca1d97a3e0f44b9e579eb6b5793edcd608f24
- **Reviewed tree**: 414a93aafd941b3d9a6c894ea14bd944384d7958 (green-1-2)
- **Rounds**: 2 (extra rounds granted: 1)
- **Last decision**: done (clean)
- **Findings**: 0 OPEN, 7 FIXED, 0 REFUTED, 20 ACCEPTED (4 accepted, 16 deferred)

The branch merged `dev` twice during the loop (fix/gate-test-scan-each, fix/gate-upstream-relock,
fix/gate-stability-scope). Verifiers reviewed the bolt's own changes, `git diff 0d37cfe HEAD` without the
verification directory, where 0d37cfe is `feature/model-selection` with current `dev`.

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 11 | 0 | done | clean |
| 2 | ok | ok | ok | 16 (7 fixed) | 0 | done | clean |

Round 2 followed an extra round granted at CP-C to fix the seven local settings guard findings of round 1.

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 0 | pass | `verification/gates/red-0-1.json` |
| red | 0 | 2 | 3 | fail; test ids without repository prefix | `verification/gates/red-0-2.json` |
| red | 0 | 3 | 3 | fail; fast-check wrapped the sentinel | `verification/gates/red-0-3.json` |
| green | 0 | 1-3 | 3 | fail; no root vitest config, `describe.each` names, 120 s command timeout | `verification/gates/green-0-{1,2,3}.json` |
| green | 0 | 4 | 3 | fail; stability selection over the argument limit after the dev merge | `verification/gates/green-0-4.json` |
| green | 0 | 5 | 0 | pass | `verification/gates/green-0-5.json` |
| red | 1 | 1 | 0 | pass; 56 assertion failures linked to 7 findings, 4 passing regression guards | `verification/gates/red-1-1.json` |
| green | 1 | 1 | 3 | fail; one test in the coverage run under load | `verification/gates/green-1-1.json` |
| green | 1 | 2 | 0 | pass | `verification/gates/green-1-2.json` |

- Changed-line coverage: 0.9236 (threshold 0.8); changed-branch coverage threshold 0.75: pass
- Stability runs: 3 over 103 bolt tests, flaky tests: none
- Mutation (advisory): not configured

## Findings by Status

### OPEN

None.

### FIXED

Round 1 findings of the local settings commit guard (`integrations/specsmd/src/hook/local-settings-rule.ts`), fixed in
the extra round (commit c71ed31), repro tests in `integrations/specsmd/src/hook/local-settings-rule-findings.test.ts`:

- f-4b7d678ef2b1 (medium): forced add with a git pathspec glob such as `'*.yaml'` or `'*'` is allowed
- f-f329473a7f26 (medium): forced-add glob check used segment-bound matching; git pathspec `*` crosses `/`
- f-56cba70dd38e (medium): cwd tracking ignored subshell scopes, `pushd` and `cd` with options
- f-56e2637e51c2, f-489da6fe5618 (low): pathspec magic resolved as a literal path
- f-ca6676758141, f-223ce9a5a884 (low): abbreviated and alias options of `git add` not recognized

### REFUTED

None.

### ACCEPTED

Approved by Egor Morozov at CP-C.

- f-27eea9ef1911 (low), accepted: no test checks the published JSON Schemas against the design examples; the schemas are
  exercised through the loader tests.
- f-5d3806498092 (low), accepted: the YAML syntax error test accepts any line and column; error type and message are
  asserted.
- f-5f3b72e843b4 (low), deferred to bolt model-config-catalog: an unsupported tier without models breaks the
  `TierCandidates.models` type.
- f-8e6efecf638c (low), deferred to the model selection runtime unit: the model id pattern accepts option-shaped ids;
  reject them or pass ids after `--` when subprocess arguments are built.
- Round 2, 3 medium and 13 low (f-3cb2a09037e3, f-ad1dd5d60a8e, f-dd00e061f1bb, f-0778f80f1430, f-13e5fab74b0b,
  f-156679aa5d20, f-2919eecf0eae, f-2c2b0079345f, f-2d336731466d, f-6e315760392c, f-728c214b778e, f-744ce9d39d3b,
  f-89c4cb05a11b, f-c4579f885c21, f-cf51e1086421, f-e07d6e26af79), deferred: staging routes the shell-command guard
  does not cover (another work tree via `git -C`, exclude-only pathspecs, shell-expanded operands, git global options,
  case-insensitive pathspecs, `update-index --add`, command wrappers, slow glob patterns). Follow-up: a bolt of this
  intent makes the repository pre-commit hook refuse a commit whose staged paths include
  `memory-bank/model-selection.local.yaml`, closing every staging route at once.

### Pre-existing

None.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | all test files | CP-B Egor Morozov |
| 2 | amendment | c-a6a6d7d73a3b | `scales.test.ts` | Egor Morozov |
| 3 | upstream | origin/dev (86b955e) | 184 files merged from dev | Egor Morozov |
| 4 | upstream | origin/dev (3defa9a) | 4 files merged from dev | Egor Morozov |
| 5 | extension | 7 guard findings | `local-settings-rule-findings.test.ts` | gate |

## Residual Risks

- The local settings guard is best effort: 16 deferred staging routes remain until the pre-commit follow-up lands; the
  `.gitignore` entry keeps a plain `git add` from staging the file.
- A YAML parse error keeps the parser error as `cause`, which quotes the source line; a later bolt that prints the full
  error chain could expose a secret value. The CLI prints only `message` today.

## Manual Criteria

- None.

## CP-C Options

1 - **Approve**: `aidlc-gate checkpoint --bolt model-config-schema --name report --approved-by <human>`, then
    `aidlc-gate complete-check --bolt model-config-schema` and `node .specsmd/aidlc/scripts/bolt-complete.cjs model-config-schema`
2 - **Fix now**: not available, the extra round is used
3 - **Accept** / 4 - **Defer**: recorded above
