---
stage: plan
bolt: tool-guards-config-protection-6d7e2dab
created: 2026-12-11T11:20:00Z
---

# Plan - tool-guards

## Objective

Deny role runs the ability to weaken check configuration (FR-10), covering story `check-config-protected`.

## Criteria

### check-config-protected

- `check-config-protected#AC-1`: **Given** a worker or role run, **When** it writes `.golangci.yml`, ESLint configuration or `tsconfig*.json` outside `owned_paths`, **Then** the write is denied
- `check-config-protected#AC-2`: **Given** a bolt that lists the path in `owned_paths`, **When** it writes the file, **Then** the write passes
- `check-config-protected#AC-3`: **Given** a bolt branch with such a change outside `owned_paths`, **When** `aidlc-git integrate` runs, **Then** it refuses
- `check-config-protected#AC-4`: **Given** such changes on the topic branch, **When** `aidlc-git intent finish` runs, **Then** the MR description lists them
- Edge cases: `none`

## Scope

Profile: `ts`

- `production_globs`, `test_globs`: profile defaults
- `stub_files`: `integrations/specsmd/src/hook/path-rules-config.ts`
- Public interfaces:
  - `isCheckConfigPath(relPath): boolean` and `uncoveredCheckConfigs(paths, ownedPaths): string[]` in `hook/path-rules-config.ts`
  - Hook: the worker check (`checkWorkerCall`) denies a native write tool, and a Bash output redirect or `tee` operand, that targets an uncovered check configuration
  - `aidlc-git integrate` refusal (exit 3), `owned_paths` read from `bolt.md` of the topic worktree
  - `composeMergeRequest` adds the section `## Check configuration changes` only when such changes exist

Definitions: check configuration is a file whose basename is `.golangci.{yml,yaml,toml,json}`, `eslint.config.{js,mjs,cjs,ts,mts,cts}`,
`.eslintrc` or `.eslintrc.{js,cjs,json,yml,yaml}`, or `tsconfig*.json`, at any depth. An `owned_paths` entry covers a path when it
matches it as a glob, or names it or one of its directories. The hook takes the bolt from `AIDLC_BOLT`, else from the active
verified bolts of the work tree; with no bolt the write is denied.

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `AC-1` | `hook/path-rules-config.test.ts`: classification; hook denies native and redirect writes of a marked run | |
| `AC-2` | same file: owned path passes; unmarked session unaffected | |
| `AC-3` | `git/finish/config-integrate.test.ts`: refusal of add, modify, delete; pass when owned; `owned_paths` widened on the bolt branch does not count | |
| `AC-4` | `git/finish/config-finish.test.ts`: section present with each change; absent without; kept in a condensed body | |

## Properties

- `AC-1`/`AC-2`: for any path, a marked write SHALL be denied exactly when it is check configuration and no owned entry covers it.

## Security Surface

- Entry points: hook input (tool name, file path, command text), `bolt.md` frontmatter, git diff names.
- Trust boundaries: the bolt branch is untrusted at integration; `owned_paths` is read from the topic worktree.
- Sinks: allow/deny decision, merge commit, MR/PR file.
- Limit: Bash writes other than redirects and `tee` are not detected by the hook; `integrate` is the enforcement point.

## Loop Settings

- Review: one review round after the green gate (`loop.rule_version` 2)
- `max_fix_passes`: 1 (project default)
- Justification: four criteria, medium complexity, security risk; the default is sufficient.

## Loop Overrides

none (`stub_files` is declared in `bolt.md`).

## Models

Pinned to `sonnet`: Codex Sol models are unavailable and the developer chose Claude workers.

## Prior Decisions

none (`decision-index.md` does not exist).
