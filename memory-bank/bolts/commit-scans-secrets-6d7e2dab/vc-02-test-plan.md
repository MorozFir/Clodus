---
stage: test
bolt: commit-scans-secrets-6d7e2dab
created: 2026-11-07T19:00:33Z
status: draft
---

# Test Plan - commit scans

## Summary

Draft only; not ready for CP-B or red. One acceptance TypeScript file contains 17 cases, including three bounded property tests; a separate infrastructure file contains nine adapter cases. Shared fixtures contain all thirteen existing rule families, harmless negatives, case handling and the mixed-value predicate. No acceptance or Vitest/Go suite tests have been executed; the coordinator permits only focused native infrastructure checks before reinitialization. No result, red classification, coverage or stability evidence is claimed.

Real git tests install a temporary executable hook calling the existing built `runGitHook`; they assert commit outcome and history as well as diagnostics. A build is a prerequisite. Source companion tests import `runGitHook` directly for substantive TypeScript coverage; subprocess behavior alone cannot produce source coverage. PATH contains only linked git/node and an optional deterministic fake executable. Fake binaries prove wrapper control flow, not real gitleaks behavior.

## Tests

- `integrations/specsmd/src/hook/git-hook-secrets.test.ts`: real commits, staged blob semantics, private diagnostics, unchanged lines, literal reviewed exclusions, pinned optional invocation and fallback decisions. Source companion cases exercise matching boundaries in process.
- `internal/research/guard/testdata/shared-secret-fixtures.json`: expected first-rule fixtures for cross-language parity; consumers remain pending.

## Stubs

No stubs created. These approved design contracts still require supported stub declarations before tests may import them:

- `internal/research/guard/catalog.go`: `LoadRules(data []byte) ([]Rule, error)`, returning sentinel `ErrNotImplemented` while stubbed.
- `integrations/specsmd/src/hook/scans/secret-rules.ts`: `loadSecretRules(data: string): readonly SecretRule[]` and `scanSecretText(text: string, rules: readonly SecretRule[]): string | undefined`, throwing `NotImplementedError` while stubbed.
- Catalog shape: `{schema: "secret-rules/v1", rules: [{id, pattern, flags?, accept?}]}`; case flag `i`, named acceptance predicate `mixed-value`. Existing `DefaultRules` and `Detector` remain compatible.
- Exclusion shape: `schema: secret-scan-allow/v1`, `paths: [{path: <literal repository-relative directory or file>, reason: <nonempty reviewed reason>}]`. Directory exclusions cover only their literal subtree; file exclusions match exactly.

## Traceability

The two temporary `manual` entries below identify blocked draft work; they are not waivers or claims that these criteria cannot be automated. Replace them with executable parity/add-rule test IDs once stub declarations and harness routing are approved. All listed acceptance tests are unexecuted. Initially passing truthful cases must retain their assertions; any red-gate manual classification requires concrete later execution evidence.

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "shared-secret-rules#AC-1": { manual: "DRAFT BLOCKED: parity consumer requires declared Go/TypeScript loader stubs and approved mixed-language execution/report routing; implement before CP-B, no waiver." }
  "shared-secret-rules#AC-2": { manual: "DRAFT BLOCKED: added-rule catalog test requires declared loader stubs; implement before CP-B, no waiver." }
  "staged-secret-refused#AC-1":
    tests:
      - "integrations/specsmd/src/hook/git-hook-secrets.test.ts::staged secret commit > refuses an added secret with path line and rule without creating history"
      - "integrations/specsmd/src/hook/git-hook-secrets.test.ts::staged secret source hook > reports the staged path line and rule while keeping the matched value private"
  "staged-secret-refused#AC-2":
    tests:
      - "integrations/specsmd/src/hook/git-hook-secrets.test.ts::staged secret commit > property: bounded known secret values never enter refusal diagnostics"
  "staged-secret-refused#AC-3":
    tests:
      - "integrations/specsmd/src/hook/git-hook-secrets.test.ts::staged secret commit > property: unchanged secret lines survive bounded unrelated edits"
      - "integrations/specsmd/src/hook/git-hook-secrets.test.ts::staged secret source hook > accepts unrelated edits around unchanged secrets"
  "staged-secret-refused#AC-4":
    tests:
      - "integrations/specsmd/src/hook/git-hook-secrets.test.ts::secret path exclusions > property: only the literal excluded directory subtree is permitted"
      - "integrations/specsmd/src/hook/git-hook-secrets.test.ts::secret path exclusions > excludes an exact reviewed file while scanning its filename neighbor"
      - "integrations/specsmd/src/hook/git-hook-secrets.test.ts::secret path exclusions > permits the reviewed intentional sample subtree"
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
  - { ref: "staged-secret-refused#AC-2", test: "integrations/specsmd/src/hook/git-hook-secrets.test.ts::staged secret commit > property: bounded known secret values never enter refusal diagnostics" }
  - { ref: "staged-secret-refused#AC-3", test: "integrations/specsmd/src/hook/git-hook-secrets.test.ts::staged secret commit > property: unchanged secret lines survive bounded unrelated edits" }
  - { ref: "staged-secret-refused#AC-4", test: "integrations/specsmd/src/hook/git-hook-secrets.test.ts::secret path exclusions > property: only the literal excluded directory subtree is permitted" }
extensions: {}
```

## Properties

- Diagnostics: eight generated sixteen-character uppercase/digit suffixes form known AWS shapes; every refusal must report the rule and omit the whole matched value (seed 6242).
- Unchanged lines: six generated AWS suffixes and one through eight harmless replacement lines; an unrelated edit must commit without reporting the unchanged secret (seed 6243).
- Exclusions: six generated two through eight lowercase-character directory components; separately committed literal descendants succeed and neighboring prefix directories fail with rule/path and unchanged HEAD (seed 6244).
- Pending fourth generator: bounded shared-fixture index plus harmless prefix/suffix placement must preserve expected first-rule identity in both languages. Add only after supported loader stub declarations.

## Pending Verification and Manual Evidence

No acceptance test or Vitest/Go suite has run. Focused native infrastructure evidence appears below. Therefore no initially passing acceptance cases have been classified manual and no test is claimed red. Before any test invocation, use the existing `withTestRunLock` from `integrations/specsmd/dist/run/scheduler/test-lock.js`, the shared git common directory and project limits (`max_parallel_runs: 1`, `max_workers: 6`). Do not add another lock implementation or invoke the broad suite during test authoring.

Before CP-B: complete parity and added-rule consumers, fourth generator, execute only authored tests under the shared lock and record actual individual outcomes; resolve mixed-language test identity/stability/coverage and catalog snapshot support. Do not make passing tests fail artificially.

Before CP-C: supplement fake executables with an isolated official/build-from-tag gitleaks v8.24.2 run, recording provenance, native `git --pre-commit --redact --staged` invocation, staged additions, removal-only and unchanged-secret behavior, sanitized diagnostics and cwd/environment configuration behavior. No real binary evidence currently exists.

## Extensions

None.

## Mixed Harness Draft

Commands use `node integrations/specsmd/src/hook/scans/mixed-test-harness.js` followed by `list --out {out}`, `test --out {out}`, `selected --out {out} --regex {regex}`, or `coverage --dir {dir}` (optional `--out`). Coverage defaults its test report to `{dir}/tests.json`. The helper `mixed-test-helpers.js` and nine infrastructure cases in `mixed-test-harness.test.ts` are test infrastructure, never scanner implementation.

List runs Vitest static discovery and Go `test -list ^Test` only; Go test declarations map top-level names to real source files. Dynamic subtest names appear only after actual Go JSON execution. The selected command executes the relevant Go package completely, then filters test records with the requested JavaScript regex; a nonselected failure still makes the command fail. Full TypeScript discovery/suite remains unchanged. Go execution is restricted to `./internal/research/guard`, with `-race -count=1`.

Go coverprofile conversion follows the existing project parser: measured basic blocks expand to inclusive line ranges and overlapping counts use maximum. This is a line approximation from block counters, not exact statement-line instrumentation. No Go branch or function counters are synthesized. Original Go coverprofile is retained alongside merged lcov. JSON catalog files do not have executable coverage counters and require locked data/fixture tests, not invented lcov records. After supported reinitialization, create the actual thirteen-rule catalog as locked oracle data, preserving current ordering and portable flag/predicate semantics, then add its loader tests after supported sentinel-stub declarations.

Gate test/selected/coverage commands already hold the shared lock; this adapter must not acquire it again. List does not execute test bodies. Direct manual test invocations require the existing shared lock. Worker count comes from the existing execution-limits loader, with an explicit gate-supplied worker argument forwarded when present. Build is required before subprocess acceptance runs.

Infrastructure-only evidence: a focused native Node fixture selfcheck completed 18/18 assertions while holding the existing `withTestRunLock`, using the actual execution limit `max_parallel_runs: 1`. It checked synthetic report statuses, missing/partial outcomes, package failures, and measured coverage conversion. This was not a Vitest, list, Go suite or acceptance-test run and does not establish acceptance red, coverage or stability. Supplemental latest-revision native selfchecks completed 24/24 assertions under the same shared lock: missing-whole-test and partial/malformed input, exact dynamic selection, skipped status, unselected/package failure retention, existing `secrets.go` source resolution, measured block conversion, invalid coverage mode/range/count/source, and nested process-group cancellation. The cancellation fixture used a 1500 ms outer executor and 250 ms inner executor; the child completed with status zero after catching the inner timeout, and the recorded grandchild was absent from `/proc`. This is focused executor-mechanism evidence, not a full gate/adapter timeout integration run.

The adapter uses the existing effective command-timeout resolver (environment, bolt and project precedence). Its whole-command deadline is 80% of that timeout, measured before configuration loading, and every child receives only the remaining budget through the existing process-group-killing executor. Exhausted budgets refuse launch. No timeout threshold is increased.

Exact transcript-native script bodies, stdout, session/chunk identifiers, captured tool-call durations, assertion labels and unavailable timestamp/revision information are preserved in [infrastructure-evidence/README.md](infrastructure-evidence/README.md), with separate first and supplemental script files. Saving these artifacts did not rerun checks. The cleanup evidence remains a synthetic shared-executor mechanism check; full mixed-adapter/gate expiration integration is not claimed.
