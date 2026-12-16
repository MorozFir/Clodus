---
stage: implement
bolt: installer-package-package-c6e56de3
created: 2026-12-16T17:42:00Z
---

# Implementation Notes - installer-package

## Summary

The workspace `integrations/installer` now has the `clodus` front end, a validated template manifest with its build
check, and an assembly step that writes `dist/tools/` and `dist/templates/`. The 36 locked test cases pass.

## Files Changed

- [x] `integrations/installer/src/cli/manifest.ts` - manifest parsing with path validation, loading and the build check.
- [x] `integrations/installer/src/cli/build.ts` - assembly of tools and templates; as an entry point it builds the package of this repository and prints every check problem.
- [x] `integrations/installer/src/cli/main.ts` - help, version, the four subcommands (each exits 1 as not implemented), usage errors with exit 2.
- [x] `integrations/installer/src/cli/version.ts` - version read from the package.json of the package.
- [x] `integrations/installer/src/templates/manifest.json` - `managed` entries for all files of the managed directories and `seed` entries for the templates.
- [x] `integrations/installer/src/templates/files/` - templates for the Claude settings, the MCP configuration, `CLAUDE.md`, `AGENTS.md`, five `memory-bank/*.yaml` files and the test execution policy.
- [x] `integrations/installer/package.json` - `build` runs the assembly after compilation; `prepack` added.
- [x] `package-lock.json` - edited by hand: root name `clodus-workspace`, the installer workspace entry and the `node_modules/clodus` link.

## Decisions

- **Assembly is part of `build`**: a missing source or an unlisted managed file fails the project build command, not only packaging.
- **`prepack` rebuilds both packages**: it removes the installer `dist/`, builds `integrations/specsmd` and then the installer. It needs installed dev dependencies.
- **Tools are copied from `integrations/specsmd/dist`**: test files and test helpers left by older builds are skipped.
- **Stricter manifest parsing**: besides absolute and `..` paths, backslashes, drive letters, repeated targets and the reserved target `manifest.json` are rejected.
- **Settings and policy files are `seed`**: an existing project file is not replaced.
- **No standards entry**: the standards of a target project start empty; creating the empty directory is left to the install step.
- **Template defaults differ from this repository**: worktree provider `git`, CI required for merge, coverage thresholds 0.8, verification profiles for generic `src/` and Go layouts.

## Fix Pass

- Finding `f-95c81b486a80`: `.claude/THIRD_PARTY_NOTICES.md`, which toolkit files refer to for license texts, is now a `managed` manifest entry. It lies outside the directories of the build check, so the check does not require it; the locked tests of `test/cli/third-party-notices.test.ts` do.

## Deviations

None from the interfaces of `vc-01-plan.md`. The manifest declares no `overlay-dir` entry: no story or design names an
overlay directory yet.

## Conflicts Raised

None

## Green Gate

- Last green report: none, the gate was not run at this stage
- Attempts in this round: 0

## Dependencies Added

- [x] `yaml` - runtime dependency of the packed tools (declared with the stubs, version range of `integrations/specsmd`).

## Developer Notes

- A new file under `.specsmd/` or `.claude/agents|skills|commands/` must be added to the manifest, otherwise the build fails.
- Not verified: a real `npm pack` with `prepack`, `npm install` against the edited lockfile, running a packed tool, and loading the template YAML files with the tool loaders.
- Managed files are copied verbatim; only a sample was read for references specific to this repository.
