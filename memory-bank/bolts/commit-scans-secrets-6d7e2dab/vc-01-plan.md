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
- stub_files: none; pre-commit integration is exercised through the existing runGitHook interface.
- Public interfaces: Go DefaultRules/Detector remain compatible; shared versioned JSON rule catalog with portable patterns, flags and named acceptance predicates; TypeScript staged scanner; reviewed YAML path exclusions.

## Planned Traceability

1. shared-secret-rules#AC-1: shared fixture parity via Go scanner invoked from the TypeScript acceptance test.
2. shared-secret-rules#AC-2: mutate a temporary rule catalog, then prove both language loaders apply the added rule.
3. staged-secret-refused#AC-1: real git commit with installed pre-commit hook rejects a synthetic secret and reports staged path, new-file line and rule id.
4. staged-secret-refused#AC-2: bounded deterministic generated secret values never appear in refusal output.
5. staged-secret-refused#AC-3: change an unrelated line of a committed file holding a pre-existing secret; commit succeeds.
6. staged-secret-refused#AC-4: reviewed path exclusion permits intentional samples; neighboring paths stay scanned.
7. gitleaks-optional#AC-1: hermetic pinned executable captures staged input and refuses on finding.
8. gitleaks-optional#AC-2: absent and mismatched executables print one notice while own rules still refuse secrets.

## Properties

- For any bounded generated known secret value, refusal output SHALL contain no matched value (staged-secret-refused#AC-2).
- For any shared fixture, Go and TypeScript SHALL report identical first rule ids (shared-secret-rules#AC-1).
- For any unchanged secret line and bounded unrelated edit, the scanner SHALL not report that line (staged-secret-refused#AC-3).
- For any excluded directory and neighboring prefix path, only the literal directory subtree SHALL be excluded (staged-secret-refused#AC-4).

## Design and Security Surface

Use JSON embedded by Go in internal/research/guard and read by TypeScript from the installed repository root. Normalize flags, named capture syntax and mixed letter/digit predicates explicitly; preserve existing detector behavior and rule ordering. Tests may use a Go test helper accepting an external catalog to prove a newly added rule is consumed rather than duplicating production rules.

Read staged blobs and zero-context diffs with Git, no shell interpolation, no worktree-content fallback, no external diff/textconv. Handle initial commits, renamed files, raw NUL-delimited paths, detached HEAD and staged-only changes. Fail closed on unreadable catalog/index, malformed exclusions or scanner execution failures. Exclude literal normalized repository-relative directory subtrees only, with reviewed reasons; intentional samples live at internal/research/secretsamples. Never emit subprocess output that may contain secret values. Optional executable detection and invocation have bounded time/output and use argv arrays. Pin gitleaks version explicitly in scanner configuration (8.24.2), provide staged diff over stdin, and suppress raw findings. Entry points are index blobs, paths, catalog, exclusions and PATH binary; sinks are child-process stdin and sanitized stderr. Stage 2 tests use hermetic fake optional binaries, no network.

## Loop Settings

One review round after green; max_fix_passes: 1 (project default). Eight criteria, two languages and a security boundary justify the normal independent review and a bounded fix pass.

## Loop Overrides

Add Go production/test and shared catalog globs to ts profile so all changed artifacts are covered by the lock and review. No threshold or suite command overrides. The TypeScript tests execute the relevant Go parity tests under the same scheduler lock. Build, typecheck, lint, full format:check and green gate are required.

## Prior Decisions

No decision-index.md exists. Preserve literal trusted_ignored_paths policy; do not change suite dispatch definitions, protected branch rules or test concurrency. Documentation is delivered by the dependent guards-docs-sync bolt; implementation notes describe interfaces and operational behavior for that handoff.
