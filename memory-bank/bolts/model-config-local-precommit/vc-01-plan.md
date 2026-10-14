---
stage: plan
bolt: model-config-local-precommit
created: 2026-10-14T16:02:00Z
---

# Plan - model-config

## Objective

The repository pre-commit hook (`aidlc-hook git-hook pre-commit`, `integrations/specsmd/src/hook/git-hook.ts`) gets a
rule `local-settings` that refuses a commit whose staged paths include `memory-bank/model-selection.local.yaml`. The
rule closes every staging route of the personal settings file that the shell-command guard of bolt
`model-config-schema` does not see (forced adds in other work trees, exclude-only pathspecs, shell-expanded operands,
`update-index --add`, aliases, wrappers such as `env`/`xargs`, case-insensitive pathspecs). Story:
`local-settings-pre-commit`.

## Criteria

### local-settings-pre-commit

- `local-settings-pre-commit#AC-1`: **Given** the repository git hooks are installed and `memory-bank/model-selection.local.yaml` is staged (added, modified or renamed to that path), **When** `git commit` runs, **Then** the pre-commit hook refuses the commit with a message naming the file and how to unstage it (`git restore --staged <path>`)
- `local-settings-pre-commit#AC-2`: **Given** the file is staged in a linked work tree or under a different letter case on a case-insensitive work tree, **When** `git commit` runs there, **Then** the commit is refused the same way
- `local-settings-pre-commit#AC-3`: **Given** the file is staged for deletion only, **When** `git commit` runs, **Then** the commit is allowed (removing an accidentally committed file must stay possible)
- `local-settings-pre-commit#AC-4`: **Given** no staged path matches, **When** `git commit` runs, **Then** the existing pre-commit rules decide as before
- `local-settings-pre-commit#AC-5`: **Given** `git diff --cached` cannot be read, **When** the hook runs, **Then** the commit is refused (fail-closed)
- Edge cases: `none` (the story lists none; the derived situations below are covered as tests of AC-1, AC-2 and AC-4)

Derived situations planned as tests (not separate criteria):

1. Unborn branch (first commit of a repository) with the file staged: refused (AC-1).
2. Detached HEAD with the file staged: refused; the rule runs before the branch rule, which accepts a detached HEAD
   (AC-1).
3. Hook started from a subdirectory of the work tree: refused (AC-1); staged paths are compared relative to the top
   level.
4. `git commit -a` / `git commit <path>` use a temporary index named by `GIT_INDEX_FILE` in the hook environment: the
   rule reads that index, because the git runner passes the hook environment through (AC-1).
5. Paths that only resemble the file (`memory-bank/model-selection.local.yaml.bak`,
   `other/memory-bank/model-selection.local.yaml`, `memory-bank/model-selection.yaml`): not matched (AC-4).
6. On a case-sensitive work tree (`core.ignorecase` false or unset) a path that differs only in letter case is not the
   personal file: not matched (AC-2 / AC-4 boundary).
7. On a protected branch with the file staged: the refusal names the `local-settings` rule first (AC-1, technical
   note on rule order).

## Scope

Profile: `ts`

- `production_globs`: `integrations/specsmd/src/**/*.ts` (profile default); owned change limited to
  `integrations/specsmd/src/hook/git-hook.ts` (pre-commit rule)
- `test_globs`: profile defaults; new test file `integrations/specsmd/src/hook/git-hook-local-settings.test.ts`
- `stub_files`: `integrations/specsmd/src/hook/git-hook.ts` (the stub adds the exported pure matcher below, throwing
  `NotImplementedError`; `preCommit` is not changed by the stub)
- Public interfaces touched:
  - `aidlc-hook git-hook pre-commit` behaviour and its stderr line format `git hook [local-settings]: <text>`
  - new export `stagedLocalSettings(paths: readonly string[], ignoreCase: boolean): string | null` in
    `git-hook.ts`: returns the first staged path that names the personal file (exact match, or case-folded match when
    `ignoreCase`), `null` otherwise
  - reused: `LOCAL_SETTINGS_PATH` from `integrations/specsmd/src/hook/local-settings-rule.ts`

Implementation outline (for the implementer; tests do not depend on it beyond the interfaces above):

1. `preCommit` first runs `git diff --cached --name-only -z --diff-filter=d` (argument array, hook environment passed
   through); a non-zero exit refuses the commit with rule `local-settings` (fail-closed).
2. `core.ignorecase` is read with `git config --type=bool --get core.ignorecase`; `true` enables case folding.
3. A match prints `git hook [local-settings]: ...` naming the staged path and
   `git restore --staged <path>`, and the hook exits 1 before the branch rules run.
4. No match: the existing branch rules run unchanged.

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `local-settings-pre-commit#AC-1` | `git-hook-local-settings.test.ts` :: pre-commit local-settings rule > refuses an added / modified / renamed personal file and names the file and git restore --staged; refuses on an unborn branch, on a detached HEAD, from a subdirectory, with GIT_INDEX_FILE, before the protected-branch rule | |
| `local-settings-pre-commit#AC-2` | `git-hook-local-settings.test.ts` :: refuses in a linked work tree; refuses a letter-case variant with core.ignorecase true; `stagedLocalSettings` case folding | |
| `local-settings-pre-commit#AC-3` | `git-hook-local-settings.test.ts` :: allows a deletion-only staging of the personal file (paired with a refused add in the same test, so the test fails before implementation) | |
| `local-settings-pre-commit#AC-4` | `git-hook-local-settings.test.ts` :: look-alike paths and case variants on a case-sensitive tree leave the branch rules deciding; property over arbitrary path lists | |
| `local-settings-pre-commit#AC-5` | `git-hook-local-settings.test.ts` :: refuses when `git diff --cached` fails (e.g. `GIT_INDEX_FILE` names a corrupt index) | |

No manual criteria.

## Properties

- `local-settings-pre-commit#AC-1`/`#AC-4`: For any list of repository-relative paths, `stagedLocalSettings(paths,
  false)` SHALL return a path exactly when the list contains `memory-bank/model-selection.local.yaml`, and SHALL return
  that path.
- `local-settings-pre-commit#AC-2`: For any list of paths, `stagedLocalSettings(paths, true)` SHALL return a path
  exactly when some path equals `memory-bank/model-selection.local.yaml` after case folding of both sides.

## Security Surface

- Entry points: `aidlc-hook git-hook pre-commit` started by git; hook environment (`GIT_DIR`, `GIT_INDEX_FILE`,
  `GIT_WORK_TREE`); staged path names from the index.
- Trust boundaries: staged path names are user data (may contain newlines, control characters, non-UTF-8 bytes);
  `-z` output avoids quoting and line-splitting ambiguity.
- Sinks: `git` subprocess with an argument array (no shell); stderr message that echoes a staged path.
- Residual by design: `git commit --no-verify` and uninstalled hooks skip every pre-commit rule; the
  `.gitignore` entry and the shell-command guard remain the first layers.

## Loop Overrides

none

## Carried Findings

The 16 findings deferred by `model-config-schema` (listed in `bolt.md`) are closed by AC-1/AC-2 as staging routes:
whatever command staged the file, the commit is refused. Findings that describe precision defects of the
shell-command guard itself rather than a staging route (`f-2c2b0079345f` negated add options deny unrelated adds,
`f-2d336731466d` regex backtracking on forced globs, `f-cf51e1086421` POSIX bracket classes) concern
`local-settings-rule.ts`, outside the owned path, and stay accepted with their original rationale.

## Prior Decisions

none (`memory-bank/standards/decision-index.md` does not exist)
