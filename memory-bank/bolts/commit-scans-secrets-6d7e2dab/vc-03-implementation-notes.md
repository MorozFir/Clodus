---
stage: implement
bolt: commit-scans-secrets-6d7e2dab
created: 2026-12-10T17:15:00Z
---

# Implementation notes - commit scans

## Files

- `internal/research/guard/catalog.go`: loader of the embedded shared catalog.
- `internal/research/guard/secrets.go`: `DefaultRules` now reads the catalog; the inline rule list is removed.
- `integrations/specsmd/src/hook/scans/secret-rules.ts`: TypeScript loader and matcher of the same catalog.
- `integrations/specsmd/src/hook/scans/staged-secrets.ts`: scan of added lines of the index, message lines.
- `integrations/specsmd/src/hook/scans/exclusions.ts`: `secret-scan-allow/v1` parser and literal path matching.
- `integrations/specsmd/src/hook/scans/gitleaks.ts`: optional run of gitleaks 8.24.2.
- `integrations/specsmd/src/hook/git-hook.ts`: `pre-commit` runs the scan after the index and branch rules, rule id
  `secret`.
- `memory-bank/secret-scan-allow.yaml`: excludes `internal/research/secretsamples`.

## Decisions

- The catalog is read from the toolkit repository that holds the build, not from the repository being committed to.
- `\s` and `.` are rewritten for JavaScript to keep the RE2 meaning.
- Only added lines are scanned; a shape split between an added and an unchanged line is not reported.
- Exclusions are read from the index, so an unstaged edit of the file has no effect.
- A diff, catalog or exclusion read failure refuses the commit. Binary files are scanned as text.
- A path that itself holds a secret shape is not printed.
- gitleaks gets a configuration with the default rules and the reviewed exclusions through `--config`, which takes
  precedence over `GITLEAKS_CONFIG` and the repository `.gitleaks.toml` (`cmd/root.go`, `initConfig` of v8.24.2).
  Inline allow comments are ignored. Its output is never forwarded.
- The configuration is `gitleaks.toml` (mode 0600) in a new directory (mode 0700) under the system temporary
  directory, made by `withPrivateFiles` of `git/commands/commit-files.ts` and removed after the run, also on failure.
  The resolved absolute path is passed to gitleaks.
- The commit is refused when that file cannot be written or removed, or when the temporary directory resolves to a
  path inside the repository (finding f-f43f32ee44e6, previously the configuration went through
  `GITLEAKS_CONFIG_TOML`, which v8.24.2 does not read).
- The notice about an unavailable gitleaks is printed for every commit that adds or modifies staged files; a
  deletion-only commit is not scanned.

## Known limits

- With the `i` flag, `\b` in JavaScript treats U+017F and U+212A as word characters; RE2 does not.
- The JavaScript matcher backtracks; a very long single token run in an added line can slow the hook.
- A `.gitleaksignore` file of the committed repository still applies to gitleaks; the built-in rules are not affected.
- A hook process ended by a signal during the gitleaks run leaves the temporary configuration behind; it holds only
  the default rules switch and the excluded path patterns.

## Real binary check

gitleaks built from tag v8.24.2 with `go install` (module sum `h1:z7bpKxdQfgOOTHz4KFCzuQ3jExVFwBKAN3vbn+ONZY0=`),
synthetic token, hook run from `dist`. As expected: clean addition and removal-only and unchanged-token edits accepted,
added token refused, inline allow comment and `GITLEAKS_CONFIG` of the environment have no effect, token not printed.
Failed: excluded path refused; repository `.gitleaks.toml` silenced the scan.

These results precede the `--config` change. The real binary check was not repeated after it; the two failed cases
are covered after the change only by the fake binary of the locked tests.

## Fix pass 1 checks

Build, typecheck, prettier and eslint of `scans/gitleaks.ts` pass; `git-hook-secrets.test.ts` passes (22 tests). A
temporary script against `dist` confirmed refusal for a missing temporary directory and for one inside the repository,
directly or through a symbolic link.

## Test amendments (conflicts resolved as test-wrong, by recommendation)

- `git-hook-local-settings.test.ts`, two cases: empty stderr replaced by "nothing but the single gitleaks notice".
- `mixed-test-harness.test.ts`, one case: arrow body braces for the lint gate; assertions unchanged.

## Execution

The frozen role models of the bolt are Codex models. The implementation was written by the Claude worker session of
the bolt, without a separate `aidlc-implementer` run.
