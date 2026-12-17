---
stage: plan
bolt: commit-scans-content-6d7e2dab
created: 2026-12-10T20:39:58Z
---

# Plan - commit scans (content)

## Objective

Extend the staged-diff scan of `pre-commit` with two rules: invisible Unicode in agent files (FR-11) and personal absolute paths in public files (FR-12).

## Criteria

### invisible-unicode-refused

- `invisible-unicode-refused#AC-1`: **Given** an added line with a bidirectional control or a zero-width character in a scoped path, **When** `git commit` runs, **Then** it is refused with file, line and code point
- `invisible-unicode-refused#AC-2`: **Given** Cyrillic or ordinary Unicode text, **When** `git commit` runs, **Then** it passes
- `invisible-unicode-refused#AC-3`: **Given** such a character outside the scope, **When** `git commit` runs, **Then** it passes
- Edge cases: none

### personal-path-refused

- `personal-path-refused#AC-1`: **Given** an added `/home/<name>`, `/Users/<name>` or `C:\Users\<name>` in a scoped path, **When** `git commit` runs, **Then** it is refused
- `personal-path-refused#AC-2`: **Given** an obvious placeholder, **When** `git commit` runs, **Then** it passes
- `personal-path-refused#AC-3`: **Given** a path under `memory-bank/`, **When** `git commit` runs, **Then** it passes
- Edge cases: none

## Scope

Profile: `ts`

- `production_globs`, `test_globs`: profile defaults
- `stub_files`: `integrations/specsmd/src/hook/scans/unicode.ts`, `integrations/specsmd/src/hook/scans/personal-paths.ts`
- Public interfaces touched (repository paths are relative, `/` separated):
  - `unicode.ts`: `isUnicodeScoped(path: string): boolean`; `findInvisible(line: string): string | undefined` (first hit as `U+XXXX`)
  - `personal-paths.ts`: `isPersonalPathScoped(path: string): boolean`; `hasPersonalPath(line: string): boolean`
  - hook output: `git hook [unicode]: <path>:<line>: U+XXXX`; `git hook [personal-path]: <path>:<line>: personal path`; exit 1. The matched path value is never printed.

### Fixed interpretations

- Characters: U+061C, U+200B-U+200F, U+202A-U+202E, U+2060, U+2066-U+2069, U+FEFF.
- Unicode scope: root directories `.claude/`, `.codex/`, `.specsmd/`, `agents/`, `memory-bank/standards/`; files named `CLAUDE.md` at any depth.
- Path scope: root directories `docs/`, `.claude/`, `agents/`, `deploy/`, `scripts/`; files matching `README*.md` at any depth. `memory-bank/` is never in scope.
- Path forms: `/home/NAME` and `/Users/NAME` not preceded by a letter, digit, `_`, `.` or `-` (so URL paths pass); drive-letter `X:\Users\NAME` with `\`, `\\` or `/` separators.
- Placeholders: a name that does not start with a letter or digit (`<name>`, `$USER`, `{user}`, `%USERNAME%`, `*`, `...`), or one of `user`, `username`, `name`, `you`, `yourname`, `your-name`, `youruser`, `example`, `public`, `shared` (case-insensitive).
- The secret allow-list (`memory-bank/secret-scan-allow.yaml`) covers the secret rule only.

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `invisible-unicode-refused#AC-1` | `git-hook-content.test.ts` | each character class, file/line/code point |
| `invisible-unicode-refused#AC-2` | `git-hook-content.test.ts` | red only together with a refusal assertion, else established behaviour |
| `invisible-unicode-refused#AC-3` | `git-hook-content.test.ts` | same |
| `personal-path-refused#AC-1` | `git-hook-content.test.ts` | three forms |
| `personal-path-refused#AC-2` | `git-hook-content.test.ts` | unit predicate, red through the stub |
| `personal-path-refused#AC-3` | `git-hook-content.test.ts` | unit predicate, red through the stub |

## Properties

- `invisible-unicode-refused#AC-2`: For any text without the listed code points, `findInvisible` SHALL return nothing.

## Security Surface

- Entry points: staged paths and added lines of the index.
- Trust boundaries: file content written by anyone, including agents, into the repository.
- Sinks: hook stderr and exit status. No file writes, no shell.

## Loop Settings

- Review: one review round after the green gate, at the end of the bolt (`loop.rule_version` 2 of the snapshot)
- `max_fix_passes`: 1 (project default)
- Justification: two small scan rules, six criteria.

## Loop Overrides

none

## Prior Decisions

none (no decision index in the repository). Edge-case report: written by the bolt worker per `remaining-work-policy.md`, no separate auditor.
