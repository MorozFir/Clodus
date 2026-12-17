---
stage: test
bolt: commit-scans-secrets-6d7e2dab
created: 2026-11-07T19:00:33Z
status: approved
---

# Test Plan - commit scans

## Summary

Test authoring is complete and CP-B was recorded by coordinator recommendation at 2026-11-09T15:38:12Z. Current authored total is 35 identities: 20 TypeScript acceptance cases, three Go cases and twelve infrastructure cases. Four bounded acceptance generators remain executable. The catalog contains thirteen existing rule families and the shared fixtures contain eighteen cases.

Supported red `red-0-1.json` passed at 2026-11-09T15:34:18.555Z: all eighteen unique planned identities (fifteen TypeScript, three Go) failed for accepted reasons, six `not-implemented` and twelve `assertion`; underlying selected command exit status was 1, with no gate problems or failing tests. The linked set excludes two additional failing staged-blob regressions and three established passing acceptance cases. Supported lock completed at epoch 1 with 706 files, name sources runner 518 / scan 188 and no warnings. No coverage, stability or green pass is claimed.

The distinct historical selected baseline remains immutable: command status 1, duration 128322 ms, all 33 then-authored identities observed, twenty failed (seventeen TypeScript and three Go) and thirteen passed (ten infrastructure, two unchanged-secret cases and the intentional-sample regression). The two later infrastructure regressions were not selected by red and remain pending full-suite execution.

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
extensions:
  "f-f43f32ee44e6":
    tests:
      - "integrations/specsmd/src/hook/git-hook-secrets.test.ts::pinned scanner configuration > applies the reviewed exclusions to the pinned scanner and keeps the neighbor path refused"
      - "integrations/specsmd/src/hook/git-hook-secrets.test.ts::pinned scanner configuration > refuses a scanner finding despite an allow-all repository configuration that is committed"
      - "integrations/specsmd/src/hook/git-hook-secrets.test.ts::pinned scanner configuration > refuses a scanner finding despite an allow-all repository configuration that is untracked"
      - "integrations/specsmd/src/hook/git-hook-secrets.test.ts::pinned scanner configuration > passes a temporary configuration outside the repository and removes it when the scan is accepted"
      - "integrations/specsmd/src/hook/git-hook-secrets.test.ts::pinned scanner configuration > passes a temporary configuration outside the repository and removes it when the scan is refused"
    epoch: 5
```

## Properties

- Diagnostics: eight generated sixteen-character uppercase/digit suffixes form known AWS shapes; every refusal must report the rule and omit the whole matched value (seed 6242).
- Unchanged lines: six generated AWS suffixes and one through eight harmless replacement lines; an unrelated edit must commit without reporting the unchanged secret (seed 6243).
- Exclusions: six generated two through eight lowercase-character directory components; separately committed literal descendants succeed and neighboring prefix directories fail with rule/path and unchanged HEAD (seed 6244).
- Shared fixtures: four arrays of eight through sixteen generated fixture variants select one of eighteen fixtures plus zero through four harmless prefix/suffix lines; Go and TypeScript must both return the expected first-rule IDs (seed 6245). The Go oracle executes the relevant single test with explicit temporary catalog/input paths, under the already-held suite lock.

## Pending Verification and Manual Evidence

All test commands use the existing shared `withTestRunLock`; supported gate commands acquire it directly and the mixed adapter must not reacquire it. Recovery limits are `max_parallel_runs: 1`, `max_workers: 2`, disk TMPDIR and the mandatory outer memory guard. Command-local `AIDLC_GATE_COMMAND_TIMEOUT_MS=1800000` is authorized without modifying the frozen snapshot or thresholds.

AC-3 has the procedural manual-for-red classification because its two executable baseline cases already passed. They remain unchanged mandatory green regressions with CP-C acknowledgment; the intentional-sample case is also supplemental executable coverage. No passing behavior was made to fail artificially.

Before CP-C, supplement fake executables with isolated official/build-from-tag gitleaks v8.24.2 evidence: provenance, native `git --pre-commit --redact --staged`, staged additions, removal-only and unchanged-secret cases, sanitized diagnostics and cwd/environment configuration behavior. Real binary evidence remains pending; fake binaries prove wrapper control flow only.

## Extensions

- `f-f43f32ee44e6` (epoch 5): Pinned gitleaks ignores the exclusion file, so allow-listed paths are refused - `integrations/specsmd/src/hook/git-hook-secrets.test.ts::pinned scanner configuration > applies the reviewed exclusions to the pinned scanner and keeps the neighbor path refused`; `...::pinned scanner configuration > refuses a scanner finding despite an allow-all repository configuration that is committed` and `... that is untracked` (behaviour of `f-40ab08d4b990`); `...::pinned scanner configuration > passes a temporary configuration outside the repository and removes it when the scan is accepted` and `... is refused`. The fake binary models the configuration precedence of 8.24.2 only; it does not model `.gitleaksignore`, which has no linked test.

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

Prepared adapter correction recomputes counters only from actual merged assertion/suite records, retains the subprocess failure state, and retains original raw TypeScript reporting separately. The supplemental regression `mixed report adapter > recomputes merged counters from actual assertions and retains command failure` remains pending full-suite execution, outside the selected red set.

Prepared property diagnostic correction adds `includeErrorInReport: true` to all four existing bounded generators, retaining their original assertions, seeds, run counts and shrinking. This preserves the actual underlying assertion message alongside counterexamples so a genuine assertion does not become a falsely classified panic. Original baseline shrink counterexamples remain untouched in the raw reports. The supplemental regression `mixed report adapter > preserves the actual assertion cause in a bounded property failure report` remains pending full-suite execution, outside the selected red set. No acceptance failure was manufactured.

The machine `properties` list intentionally omits the passing unchanged-secret property because `plannedTests` in `integrations/specsmd/src/gate/tests/traceability.ts` includes properties in the red set. Its exact ID, generator, actual pass and mandatory green obligation remain recorded above and its source is unchanged apart from richer failure reporting. Three properties remain machine-listed for red and all four remain executable.

The corrections were reviewed before supported recovery red and lock. Their selected acceptance failures now have genuine accepted classifications; the two supplemental infrastructure regressions still require full-suite execution.

The AC-3 red classification is a coordinator procedural record based on existing executable baseline evidence. It is not a human waiver, a CP-C approval, or a claim of newly implemented behavior. Both original passing tests remain mandatory green regressions and CP-C must acknowledge their provenance.

## Recovery Red and Lock Evidence

- Red stdout/stderr: `infrastructure-evidence/recovery-red-1-1.stdout.txt` and `.stderr.txt`; guard exit 0, peak 740 MiB, minimum sampled available 11424 MiB, no memory abort.
- Lock stdout/stderr: `infrastructure-evidence/recovery-lock-1.stdout.txt` and `.stderr.txt`; guard exit 0, peak 737 MiB, minimum sampled available 11419 MiB, no memory abort.
- Gate report: `verification/gates/red-0-1.json`; immutable test hashes: `verification/test-lock.json`, epoch 1.
- Historical raw baseline reports, seeds, counterexamples and archive remain unchanged. No resource abort is classified as assertion evidence.
