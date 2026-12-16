---
stage: plan
bolt: installer-package-package-c6e56de3
created: 2026-12-16T14:10:00Z
---

# Plan - installer-package

## Objective

A publishable npm package `clodus` (workspace `integrations/installer/`) with the `clodus` front end, the built
`aidlc-*` tools and the project templates declared by one manifest. Stories: `package-layout`, `template-manifest`.

## Criteria

### package-layout

- `package-layout#AC-1`: `npm pack -w integrations/installer` produces a tarball that contains the `clodus` bin, the built `aidlc-*` tools and the project templates; no test, coverage or `memory-bank/` runtime state.
- `package-layout#AC-2`: `npx clodus --help` lists `install`, `upgrade`, `doctor`, `uninstall`; an unknown subcommand exits with code 2.
- `package-layout#AC-3`: The package version is printed by `clodus --version` and is the version written into the install records.
- Edge cases: `none`

### template-manifest

- `template-manifest#AC-1`: The manifest lists every toolkit file with its source path, target path and kind (`managed`, `seed` written only when absent, `overlay-dir` never written).
- `template-manifest#AC-2`: A build check fails when a manifest source is missing or a managed file of `.specsmd/`, `.claude/agents|skills|commands/` is not listed.
- `template-manifest#AC-3`: Project-specific files of this repository (intents, bolts, standards contents, `CLAUDE.local.md`) are not in the manifest.
- Edge cases: `none`

## Scope

Profile: `ts`, with the overrides of `bolt.md` for the installer workspace.

- `production_globs`, `test_globs`, `stub_files`: as listed in `verification:` of `bolt.md`.
- Public interfaces:
  - command `clodus`: `--help`, `--version`, subcommands `install`, `upgrade`, `doctor`, `uninstall`. The
    subcommands are implemented by later bolts; here each reports that and exits 1.
  - file format `integrations/installer/src/templates/manifest.json`:
    `{ "entries": [ { "source", "target", "kind" } ] }`. An `overlay-dir` entry has `target` only.
  - `src/cli/version.ts`: `packageVersion()`, the single source for `--version` and later install records.
  - `src/cli/manifest.ts`: parsing and the build check (`checkManifest`).
  - `src/cli/build.ts`: assembles `dist/tools/` and `dist/templates/`; runs the check first.
- Repository-specific files of the target project (`settings.json` hooks, `memory-bank/*.yaml`, `CLAUDE.md`,
  `AGENTS.md`, `.mcp.json`) come from template files under `src/templates/files/`, never from the repository copies.
- The root `package.json` is renamed (npm rejects a workspace named like the root).

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `package-layout#AC-1` | test/cli/package.test.ts :: tarball has bin, tools, templates; tarball has no test, coverage or runtime state | `npm pack --dry-run --json` after the installer build |
| `package-layout#AC-2` | test/cli/cli.test.ts :: help lists the four subcommands; unknown subcommand exits 2 | runs the built bin |
| `package-layout#AC-3` | test/cli/cli.test.ts :: --version prints the package.json version; packageVersion returns it | writing the records belongs to later bolts |
| `template-manifest#AC-1` | test/cli/manifest.test.ts :: every entry has source, target and a known kind; all toolkit files listed | |
| `template-manifest#AC-2` | test/cli/manifest.test.ts :: check reports a missing source; check reports an unlisted managed file; build fails | temporary fixture trees |
| `template-manifest#AC-3` | test/cli/manifest.test.ts :: no project-specific source or target | |

## Properties

- `template-manifest#AC-2`: For any file under a managed directory that no entry lists, the check SHALL report it.

## Security Surface

- Entry points: CLI arguments; `manifest.json`.
- Trust boundaries: manifest paths become copy sources and targets.
- Sinks: file copies into `dist/`. Absolute paths and `..` segments in `source` or `target` are rejected.

## Loop Settings

- Review: one review round after the green gate, at the end of the bolt (`loop.rule_version` 2 of the snapshot)
- `max_fix_passes`: 1 (project default)
- Justification: small package, six criteria, no external input beyond CLI arguments.

## Loop Overrides

| Key | Value | Reason |
|-----|-------|--------|
| globs, `stub_files`, `profiles.ts.commands` | see `bolt.md` | the project profile covers only `integrations/specsmd` |

## Prior Decisions

none (`memory-bank/standards/decision-index.md` does not exist)
