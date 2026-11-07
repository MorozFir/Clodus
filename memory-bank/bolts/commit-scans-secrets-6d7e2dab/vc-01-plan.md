# Plan — commit scans

## Objective

Share the existing Go secret rules with the staged TypeScript pre-commit scanner and optionally run a pinned gitleaks binary.

## Criteria

### shared-secret-rules

- `shared-secret-rules#AC-1`: **Given** the shared fixture set, **When** it runs through the Go and the TypeScript scanner, **Then** both report the same rule ids
- `shared-secret-rules#AC-2`: **Given** a rule added to the source, **When** the tests run, **Then** the rule applies in both languages
- Edge cases: none

### staged-secret-refused

- `staged-secret-refused#AC-1`: **Given** an added line with a known secret shape, **When** `git commit` runs, **Then** the commit is refused with file, line and rule id
- `staged-secret-refused#AC-2`: **Given** the refusal output, **When** it is read, **Then** it holds no matched value
- `staged-secret-refused#AC-3`: **Given** the same shape in an unchanged line, **When** `git commit` runs, **Then** it is not reported
- `staged-secret-refused#AC-4`: **Given** a path in the allow-list file, **When** `git commit` runs, **Then** it is excluded
- Edge cases: none

### gitleaks-optional

- `gitleaks-optional#AC-1`: **Given** the pinned version on `PATH`, **When** `git commit` runs, **Then** `gitleaks` runs on the staged diff and a finding refuses the commit
- `gitleaks-optional#AC-2`: **Given** no `gitleaks` or another version, **When** `git commit` runs, **Then** one notice is printed and the own rules still decide
- Edge cases: none

## Scope

Profile: ts. Work is restricted to bolt owned_paths plus its own metadata.

- production_globs: profile TypeScript defaults plus internal/research/guard/**/*.go and internal/research/guard/*.json.
- test_globs: profile defaults plus internal/research/guard/**/*_test.go and internal/research/guard/testdata/**.
- stub_files: internal/research/guard/catalog.go and integrations/specsmd/src/hook/scans/secret-rules.ts (sentinel-only loader/scan interfaces; declared in the supported reinitialized snapshot). Pre-commit integration also uses the existing runGitHook interface.
- Public interfaces: Go DefaultRules/Detector remain compatible; shared versioned JSON rule catalog with portable patterns, flags and named acceptance predicates; TypeScript staged scanner; reviewed YAML path exclusions.

## Planned Traceability

1. shared-secret-rules#AC-1: shared fixture parity via Go scanner invoked from the TypeScript acceptance test.
2. shared-secret-rules#AC-2: mutate a temporary rule catalog, then prove both language loaders apply the added rule.
3. staged-secret-refused#AC-1: real git commit with installed pre-commit hook rejects a synthetic secret and reports staged path, new-file line and rule id.
4. staged-secret-refused#AC-2: bounded deterministic generated secret values never appear in refusal output.
5. staged-secret-refused#AC-3: change an unrelated line of a committed file holding a pre-existing secret; commit succeeds.
6. staged-secret-refused#AC-4: reviewed path exclusion permits intentional samples; neighboring paths stay scanned.
7. gitleaks-optional#AC-1: hermetic pinned executable captures the native staged invocation and refuses on finding; an actual pinned-binary fixture check supplements this before CP-C.
8. gitleaks-optional#AC-2: absent and mismatched executables print one notice while own rules still refuse secrets.

## Properties

- For any bounded generated known secret value, refusal output SHALL contain no matched value (staged-secret-refused#AC-2).
- For any shared fixture, Go and TypeScript SHALL report identical first rule ids (shared-secret-rules#AC-1).
- For any unchanged secret line and bounded unrelated edit, the scanner SHALL not report that line (staged-secret-refused#AC-3).
- For any excluded directory and neighboring prefix path, only the literal directory subtree SHALL be excluded (staged-secret-refused#AC-4).

## Design and Security Surface

Use JSON embedded by Go in internal/research/guard and read by TypeScript from the installed repository root. Normalize flags, named capture syntax and mixed letter/digit predicates explicitly; preserve existing detector behavior and rule ordering. Tests may use a Go test helper accepting an external catalog to prove a newly added rule is consumed rather than duplicating production rules.

Read staged blobs and zero-context diffs with Git, no shell interpolation, no worktree-content fallback, no external diff/textconv. Handle initial commits, renamed files, raw NUL-delimited paths, detached HEAD and staged-only changes. Fail closed on unreadable catalog/index, malformed exclusions or scanner execution failures. Exclude literal normalized repository-relative directory subtrees only, with reviewed reasons; intentional samples live at internal/research/secretsamples. Never emit subprocess output that may contain secret values. Optional executable detection and invocation have bounded time/output and use argv arrays. Pin gitleaks version explicitly in scanner configuration (8.24.2) and use the verified native staged git mode (git --pre-commit --redact --staged), suppressing raw findings. Do not feed an unfiltered unified diff to stdin as a substitute for staged-line semantics. Bound and control repository/environment configuration so it cannot silently suppress the optional scan; the own shared rules always execute. Entry points are index blobs, paths, catalog, exclusions and PATH binary; sinks are child-process stdin and sanitized stderr. Stage 2 tests use hermetic fake optional binaries, no network.

## Loop Settings

One review round after green; max_fix_passes: 1 (project default). Eight criteria, two languages and a security boundary justify the normal independent review and a bounded fix pass.

## Loop Overrides

Add Go production/test and shared catalog globs to ts profile so all changed artifacts are covered by the lock and review. No threshold or suite command overrides. The TypeScript tests execute the relevant Go parity tests under the same scheduler lock. Build, typecheck, lint, full format:check and green gate are required.

## Prior Decisions

No decision-index.md exists. Preserve literal trusted_ignored_paths policy; do not change suite dispatch definitions, protected branch rules or test concurrency. Documentation is delivered by the dependent guards-docs-sync bolt; implementation notes describe interfaces and operational behavior for that handoff.

## Verified pin and supplementary evidence

No existing exact version approval was found in the requirement; 8.24.2 is the explicit compatibility baseline selected for this implementation, not a claim of latest release or universal security status. Primary tagged source verifies native staged mode and redaction: https://raw.githubusercontent.com/gitleaks/gitleaks/v8.24.2/.pre-commit-hooks.yaml ; stdin scans arbitrary standard input and initializes cwd configuration: https://raw.githubusercontent.com/gitleaks/gitleaks/v8.24.2/cmd/stdin.go ; finding exit-code and redaction controls: https://raw.githubusercontent.com/gitleaks/gitleaks/v8.24.2/cmd/root.go .

Stage-2 fake executables prove wrapper control flow only. Before CP-C, record an isolated real v8.24.2 fixture run with version/provenance (verify an official asset or build the exact tag), staged additions, removal-only and unchanged-secret cases, redacted/suppressed diagnostics and cwd/environment configuration behavior. Do not run against real credentials or automatically install the optional binary in production. If a real executable cannot be validated, report that precise evidence gap rather than calling fake output real integration evidence.

Adding Go/catalog globs is not itself Go coverage evidence. Verify supported coverage/report wiring for all changed Go and TypeScript sources and escalate any unsupported profile boundary without fake reports or lowered thresholds.

## Mixed-language verification amendment

The initial ts profile could not instrument Go or truthfully report locked Go tests. The developer approved a bolt-owned locked adapter and coordinator recorded the old snapshot abort. Reinitialization is pending review of the exact command mapping; the prior snapshot must be archived by supported init --reinit, never edited.

The bolt-local verification.profiles.ts override retains full TypeScript suite selection and existing build/typecheck/lint commands. Node runs scans/mixed-test-harness.js in list/test/selected/coverage modes. Actual Go test JSON is normalized to the gate Vitest schema, preserving failures, skips, missing names and package failures. Go test -list yields top-level names mapped to their real test source; runtime reports include actual subtests. Go coverprofile basic blocks yield line counts using the existing parse-go-coverprofile.ts expansion semantics; overlapping lines use the maximum actual block count. No Go branch counts are fabricated. Actual Vitest lcov and Go line coverage are merged. Go block-derived line coverage has the same approximation limits as the existing native Go profile. Gate scheduling holds the shared test lock for execution; adapter must not recursively acquire it. Catalog JSON and adapter infrastructure are locked data, excluded from instrumented production globs. Configuration and adapter need coordinator review before reinit.

Declared interfaces for test stubs after supported reinit: Go LoadRules(data []byte) ([]Rule, error) in internal/research/guard/catalog.go; TypeScript loadSecretRules(data: string): readonly SecretRule[] and scanSecretText(text: string, rules: readonly SecretRule[]): string | undefined in scans/secret-rules.ts. Stub bodies contain only the recognized not-implemented sentinel. Catalog schema secret-rules/v1 contains rules with id, pattern, optional flags i and optional accept mixed-value. Exclusion schema secret-scan-allow/v1 contains paths objects with a literal repository-relative path and a nonempty reviewed reason.

Exact command mapping (all under verification.profiles.ts.commands):

- list: node integrations/specsmd/src/hook/scans/mixed-test-harness.js list --out {out}
- test: node integrations/specsmd/src/hook/scans/mixed-test-harness.js test --out {out}
- test_selected: node integrations/specsmd/src/hook/scans/mixed-test-harness.js selected --out {out} --regex {regex}
- coverage: node integrations/specsmd/src/hook/scans/mixed-test-harness.js coverage --dir {dir}

No build/typecheck/lint/threshold changes. Adapter and catalog additions to test_globs preserve immutable oracle infrastructure. Selected mode may execute the full bounded Go package and filter emitted selected results; an unselected Go failure must still fail the command. The adapter preserves configured worker bounds and full TypeScript suite coverage behavior.

Supported archived reinitialization completed by coordinator; CP-A recommendation recorded at 2026-11-07T21:19:18Z. Current stage: test-authoring. Preserve verification.aborted-20261107T211917Z as historical evidence.
