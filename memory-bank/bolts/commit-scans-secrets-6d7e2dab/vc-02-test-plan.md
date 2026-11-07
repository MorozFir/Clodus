---
stage: test
bolt: commit-scans-secrets-6d7e2dab
created: 2026-11-07T19:00:33Z
status: draft
---

# Test Plan - commit scans

## Summary

Test authoring is complete; execution evidence and CP-B remain pending. Two acceptance TypeScript files contain 20 cases, including four bounded property tests; one Go file contains three cases, including the external-input parity oracle; a separate infrastructure file contains twelve adapter cases. Shared fixtures contain all thirteen existing rule families, harmless negatives, case handling and the mixed-value predicate. One selected baseline ran through the actual adapter: command status 1, duration 128322 ms, all 33 then-authored case IDs observed (20 failed: 17 TypeScript and three Go; 13 passed: ten infrastructure cases, two unchanged-secret cases, and the intentional-sample regression). The current two added infrastructure regressions and diagnostic/counter corrections have not executed. No red-gate, coverage, or stability pass is claimed.

Real git tests install a temporary executable hook calling the existing built `runGitHook`; they assert commit outcome and history as well as diagnostics. A build is a prerequisite. Source companion tests import `runGitHook` directly for substantive TypeScript coverage; subprocess behavior alone cannot produce source coverage. PATH contains only linked git/node and an optional deterministic fake executable. Fake binaries prove wrapper control flow, not real gitleaks behavior.

## Tests

- `integrations/specsmd/src/hook/git-hook-secrets.test.ts`: real commits, staged blob semantics, private diagnostics, unchanged lines, literal reviewed exclusions, pinned optional invocation and fallback decisions. Source companion cases exercise matching boundaries in process.
- `internal/research/guard/testdata/shared-secret-fixtures.json`: eighteen expected first-rule fixtures consumed by both languages.
- `internal/research/guard/secret-rules.json`: the locked thirteen-rule oracle catalog, with portable named capture syntax, explicit case flags and mixed-value predicate.
- `internal/research/guard/catalog_test.go`: shared fixtures/default compatibility, added-rule application and external-input Go oracle.
- `integrations/specsmd/src/hook/scans/secret-rules.test.ts`: actual Go/TypeScript parity, temporary catalog extension with original catalog unchanged, and bounded fixture-variant parity.

## Stubs

The current supported snapshot declares both stub files. They have been created with sentinel-only bodies and no scanner implementation:

- `internal/research/guard/catalog.go`: `LoadRules(data []byte) ([]Rule, error)`, returning sentinel `ErrNotImplemented` while stubbed. Its text includes `ErrNotImplemented: NotImplementedError` so the mixed TypeScript report profile recognizes the same genuine sentinel.
- `integrations/specsmd/src/hook/scans/secret-rules.ts`: `loadSecretRules(data: string): readonly SecretRule[]` and `scanSecretText(text: string, rules: readonly SecretRule[]): string | undefined`, throwing `NotImplementedError` while stubbed.
- Catalog shape: `{schema: "secret-rules/v1", rules: [{id, pattern, flags?, accept?}]}`; case flag `i`, named acceptance predicate `mixed-value`. Existing `DefaultRules` and `Detector` remain compatible.
- Exclusion shape: `schema: secret-scan-allow/v1`, `paths: [{path: <literal repository-relative directory or file>, reason: <nonempty reviewed reason>}]`. Directory exclusions cover only their literal subtree; file exclusions match exactly.

## Traceability

Seven criteria map to red acceptance tests. AC-3 uses the coordinator procedural manual-for-red classification for established behavior actually demonstrated by two passing executable baseline cases; both remain mandatory unchanged green regressions with CP-C acknowledgment. This is not an untested manual waiver. All assertions remain intact.

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "shared-secret-rules#AC-1":
    tests:
      - "integrations/specsmd/src/hook/scans/secret-rules.test.ts::shared secret catalog > reports the expected first rule for every shared fixture in both languages"
      - "integrations/specsmd/src/hook/scans/secret-rules.test.ts::shared secret catalog > property: bounded shared fixture variants retain identical first rule ids"
      - "internal/research/guard/catalog_test.go::TestSharedCatalog_SharedFixtures"
      - "internal/research/guard/catalog_test.go::TestSharedCatalog_ExternalInput"
  "shared-secret-rules#AC-2":
    tests:
      - "integrations/specsmd/src/hook/scans/secret-rules.test.ts::shared secret catalog > applies a rule added only to a temporary catalog in both languages"
      - "internal/research/guard/catalog_test.go::TestSharedCatalog_AddedRule"
  "staged-secret-refused#AC-1":
    tests:
      - "integrations/specsmd/src/hook/git-hook-secrets.test.ts::staged secret commit > refuses an added secret with path line and rule without creating history"
      - "integrations/specsmd/src/hook/git-hook-secrets.test.ts::staged secret source hook > reports the staged path line and rule while keeping the matched value private"
  "staged-secret-refused#AC-2":
    tests:
      - "integrations/specsmd/src/hook/git-hook-secrets.test.ts::staged secret commit > property: bounded known secret values never enter refusal diagnostics"
  "staged-secret-refused#AC-3":
    manual: "Manual for red only: established behavior passed in the actual selected baseline infrastructure-evidence/selected-baseline.json: integrations/specsmd/src/hook/git-hook-secrets.test.ts::staged secret commit > property: unchanged secret lines survive bounded unrelated edits; integrations/specsmd/src/hook/git-hook-secrets.test.ts::staged secret source hook > accepts unrelated edits around unchanged secrets. Preserve both executable regressions unchanged, require them in green, and acknowledge the baseline evidence at CP-C."
  "staged-secret-refused#AC-4":
    tests:
      - "integrations/specsmd/src/hook/git-hook-secrets.test.ts::secret path exclusions > property: only the literal excluded directory subtree is permitted"
      - "integrations/specsmd/src/hook/git-hook-secrets.test.ts::secret path exclusions > excludes an exact reviewed file while scanning its filename neighbor"
      - "integrations/specsmd/src/hook/git-hook-secrets.test.ts::staged secret source hook > scans a neighboring prefix despite an exclusion"
  "gitleaks-optional#AC-1":
    tests:
      - "integrations/specsmd/src/hook/git-hook-secrets.test.ts::optional staged scanner > runs the pinned native staged mode and suppresses raw findings"
      - "integrations/specsmd/src/hook/git-hook-secrets.test.ts::staged secret source hook > suppresses external scanner output while refusing its finding"
  "gitleaks-optional#AC-2":
    tests:
      - "integrations/specsmd/src/hook/git-hook-secrets.test.ts::optional staged scanner > prints one notice for absent and retains the own-rule decision"
      - "integrations/specsmd/src/hook/git-hook-secrets.test.ts::optional staged scanner > prints one notice for 8.23.0 and retains the own-rule decision"
      - "integrations/specsmd/src/hook/git-hook-secrets.test.ts::staged secret source hook > retains own rules with absent optional binary"
      - "integrations/specsmd/src/hook/git-hook-secrets.test.ts::staged secret source hook > retains own rules with 8.23.0 optional binary"
properties:
  - { ref: "shared-secret-rules#AC-1", test: "integrations/specsmd/src/hook/scans/secret-rules.test.ts::shared secret catalog > property: bounded shared fixture variants retain identical first rule ids" }
  - { ref: "staged-secret-refused#AC-2", test: "integrations/specsmd/src/hook/git-hook-secrets.test.ts::staged secret commit > property: bounded known secret values never enter refusal diagnostics" }
  - { ref: "staged-secret-refused#AC-4", test: "integrations/specsmd/src/hook/git-hook-secrets.test.ts::secret path exclusions > property: only the literal excluded directory subtree is permitted" }
extensions: {}
```

## Properties

- Diagnostics: eight generated sixteen-character uppercase/digit suffixes form known AWS shapes; every refusal must report the rule and omit the whole matched value (seed 6242).
- Unchanged lines: six generated AWS suffixes and one through eight harmless replacement lines; an unrelated edit must commit without reporting the unchanged secret (seed 6243).
- Exclusions: six generated two through eight lowercase-character directory components; separately committed literal descendants succeed and neighboring prefix directories fail with rule/path and unchanged HEAD (seed 6244).
- Shared fixtures: four arrays of eight through sixteen generated fixture variants select one of eighteen fixtures plus zero through four harmless prefix/suffix lines; Go and TypeScript must both return the expected first-rule IDs (seed 6245). The Go oracle executes the relevant single test with explicit temporary catalog/input paths, under the already-held suite lock.

## Pending Verification and Manual Evidence

The actual baseline is recorded below. AC-3 has the coordinator procedural manual-for-red classification because both executable cases passed on the baseline, and the passing intentional-sample case remains a supplemental locked executable regression. No test is claimed red-gate approved. Before any test invocation, use the existing `withTestRunLock` from `integrations/specsmd/dist/run/scheduler/test-lock.js`, the shared git common directory and project limits (`max_parallel_runs: 1`, `max_workers: 6`). Do not add another lock implementation or invoke the broad suite during test authoring.

Before CP-B: review the actual baseline and prepared report-only corrections; do not rerun while the execution window is released to another task. The next authorized gate run must preserve all raw evidence. The supported snapshot now includes mixed-language command routing, catalog data locking and both declared stubs. Do not make passing tests fail artificially.

Before CP-C: supplement fake executables with an isolated official/build-from-tag gitleaks v8.24.2 run, recording provenance, native `git --pre-commit --redact --staged` invocation, staged additions, removal-only and unchanged-secret behavior, sanitized diagnostics and cwd/environment configuration behavior. No real binary evidence currently exists.

## Extensions

None.

## Mixed Harness Draft

Commands use `node integrations/specsmd/src/hook/scans/mixed-test-harness.js` followed by `list --out {out}`, `test --out {out}`, `selected --out {out} --regex {regex}`, or `coverage --dir {dir}` (optional `--out`). Coverage defaults its test report to `{dir}/tests.json`. The helper `mixed-test-helpers.js` and twelve infrastructure cases in `mixed-test-harness.test.ts` are test infrastructure, never scanner implementation.

List runs Vitest static discovery and Go `test -list ^Test` only; Go test declarations map top-level names to real source files. Dynamic subtest names appear only after actual Go JSON execution. The selected command executes the relevant Go package completely, then filters test records with the requested JavaScript regex; a nonselected failure still makes the command fail. Full TypeScript discovery/suite remains unchanged. Go execution is restricted to `./internal/research/guard`, with `-race -count=1`.

Go coverprofile conversion follows the existing project parser: measured basic blocks expand to inclusive line ranges and overlapping counts use maximum. This is a line approximation from block counters, not exact statement-line instrumentation. No Go branch or function counters are synthesized. Original Go coverprofile is retained alongside merged lcov. JSON catalog files do not have executable coverage counters and require locked data/fixture tests, not invented lcov records. The thirteen-rule catalog and its Go/TypeScript consumers now exist under the accepted snapshot.

Gate test/selected/coverage commands already hold the shared lock; this adapter must not acquire it again. List does not execute test bodies. Direct manual test invocations require the existing shared lock. Worker count comes from the existing execution-limits loader, with an explicit gate-supplied worker argument forwarded when present. Build is required before subprocess acceptance runs.

Infrastructure-only evidence: a focused native Node fixture selfcheck completed 18/18 assertions while holding the existing `withTestRunLock`, using the actual execution limit `max_parallel_runs: 1`. It checked synthetic report statuses, missing/partial outcomes, package failures, and measured coverage conversion. This was not a Vitest, list, Go suite or acceptance-test run and does not establish acceptance red, coverage or stability. Supplemental latest-revision native selfchecks completed 24/24 assertions under the same shared lock: missing-whole-test and partial/malformed input, exact dynamic selection, skipped status, unselected/package failure retention, existing `secrets.go` source resolution, measured block conversion, invalid coverage mode/range/count/source, and nested process-group cancellation. The cancellation fixture used a 1500 ms outer executor and 250 ms inner executor; the child completed with status zero after catching the inner timeout, and the recorded grandchild was absent from `/proc`. This is focused executor-mechanism evidence, not a full gate/adapter timeout integration run.

The adapter uses the existing effective command-timeout resolver (environment, bolt and project precedence). Its whole-command deadline is 80% of that timeout, measured before configuration loading, and every child receives only the remaining budget through the existing process-group-killing executor. Exhausted budgets refuse launch. No timeout threshold is increased.

Exact transcript-native script bodies, stdout, session/chunk identifiers, captured tool-call durations, assertion labels and unavailable timestamp/revision information are preserved in [infrastructure-evidence/README.md](infrastructure-evidence/README.md), with separate first and supplemental script files. Saving these artifacts did not rerun checks. The cleanup evidence remains a synthetic shared-executor mechanism check; full mixed-adapter/gate expiration integration is not claimed.

Ordinary native Go terminal failures are tagged `AssertionError: converted Go terminal failure` for the Vitest-shaped mixed report while preserving original output. This follows the native Go classifier's ordinary-terminal-failure assertion semantics; actual panic, fatal-runtime and timeout output is kept untagged. The regression `mixed report adapter > tags ordinary Go failures without relabeling genuine panic or timeout output` passed in the actual selected baseline. Existing 18/18 and 24/24 native evidence predates that conversion; the selected baseline is its actual execution evidence.

## Manual Criteria

- `staged-secret-refused#AC-3`: manual for red only, using the actual passing executable baseline evidence and exact IDs above. Both tests remain unchanged mandatory green regressions; CP-C acknowledges established behavior.
- Supplemental executable regression `integrations/specsmd/src/hook/git-hook-secrets.test.ts::secret path exclusions > permits the reviewed intentional sample subtree` passed in the same baseline. It stays in source and the test lock but is omitted from red criterion IDs; other exclusion cases still provide failing negative-boundary coverage.
- Real pinned-binary supplementary operational evidence remains a separate CP-C requirement, not a substitute for automated criterion tests.

Static authoring validation completed: build, typecheck, focused lint and targeted Prettier check all exited zero; Go stub/test files were formatted with gofmt. Exact commands, result sessions and stdout are recorded in [infrastructure-evidence/static-authoring-checks.md](infrastructure-evidence/static-authoring-checks.md). None of these results is test execution or red evidence.

## Actual Selected Baseline and Prepared Corrections

The untouched report `infrastructure-evidence/selected-baseline.json` and exact originals `.vitest.json`, `.go.jsonl`, `.go-list.txt`, associated stderr and adapter stdout/stderr preserve the one actual baseline. All 33 authored IDs were observed: 20 failed and 13 passed. Across all selected/skipped suite records, the merged report actually contains 6091 assertions: 20 failed, 13 passed and 6058 skipped. Its original top-level counters incorrectly retain the TypeScript-only 6088 assertions and 17 failures. Do not rewrite that evidence. The coordinator retains the derived summary/hashes separately.

Prepared adapter correction recomputes counters only from actual merged assertion/suite records, retains the subprocess failure state, and retains original raw TypeScript reporting separately. New regression `mixed report adapter > recomputes merged counters from actual assertions and retains command failure` is unexecuted.

Prepared property diagnostic correction adds `includeErrorInReport: true` to all four existing bounded generators, retaining their original assertions, seeds, run counts and shrinking. This preserves the actual underlying assertion message alongside counterexamples so a genuine assertion does not become a falsely classified panic. Original baseline shrink counterexamples remain untouched in the raw reports. New regression `mixed report adapter > preserves the actual assertion cause in a bounded property failure report` is unexecuted. No acceptance failure was manufactured.

The machine `properties` list intentionally omits the passing unchanged-secret property because `plannedTests` in `integrations/specsmd/src/gate/tests/traceability.ts` includes properties in the red set. Its exact ID, generator, actual pass and mandatory green obligation remain recorded above and its source is unchanged apart from richer failure reporting. Three properties remain machine-listed for red and all four remain executable.

No test, list, red gate or Go command was run for these prepared corrections. They require coordinator diff review before the next authorized gate execution.

The AC-3 red classification is a coordinator procedural record based on existing executable baseline evidence. It is not a human waiver, a CP-C approval, or a claim of newly implemented behavior. Both original passing tests remain mandatory green regressions and CP-C must acknowledge their provenance.
