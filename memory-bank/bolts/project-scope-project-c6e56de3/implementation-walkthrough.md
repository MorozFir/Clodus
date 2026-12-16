---
stage: implement
bolt: project-scope-project-c6e56de3
created: 2026-12-16T14:30:00Z
---

## Implementation Walkthrough: project-scope

### Summary

Project-scope install and upgrade of the template set, with a project install manifest, local-modification detection and a managed `.gitignore` block. The command handlers are plain exported functions; CLI wiring belongs to the doctor bolt. Implementation approved by coordinator (autonomous).

### Structure Overview

A pure-ish engine (`installProject`, `upgradeProject`) returns a typed report; thin handlers print the report and map errors to exit codes. The manifest and gitignore modules are independent helpers. The template set is read through the existing manifest loader from an assembled templates directory.

### Completed Work

- [x] `integrations/installer/src/project/install-manifest.ts` - hash helper, safe target resolution, read/parse/serialize of `.clodus/install-manifest.json`.
- [x] `integrations/installer/src/project/gitignore.ts` - marker-delimited block, entry list, idempotent block rewrite with CRLF preservation.
- [x] `integrations/installer/src/project/engine.ts` - install and upgrade algorithms, git repository check, dry-run support.
- [x] `integrations/installer/src/project/commands.ts` - handlers `projectInstall(opts)` and `projectUpgrade(opts)` and the exit code table.

### Handler interface (for the doctor bolt)

- Both handlers take one options object: `projectRoot`, `force`, `dryRun`, `clients` (list of names; `codex` enables `AGENTS.md`), `packageVersion`, `templatesRoot` (assembled `templates` directory with `manifest.json`), optional `out` line sink (default stdout).
- Both return a promise of a numeric exit code: 0 success (kept conflicts are reported, not failures), 1 generic error, 20 not a git repository, 21 upgrade without an install manifest. The table is exported as `PROJECT_EXIT`.
- `src/cli/main.ts` and `src/project/index.ts` are untouched.

### Key Decisions

- **Hash of the template**: the install manifest records the hash of the template content written; a file is "unmodified" when its current hash equals it.
- **Only matching files are recorded**: kept conflicts are not recorded on install, so a later upgrade treats them as locally modified.
- **Seed files**: never overwritten, also with `--force`; not updated on upgrade.
- **Exit code for conflicts**: 0, the report is the signal.
- **Unterminated `.gitignore` block**: an error instead of a guess, so outside entries are never touched.
- **Path safety**: targets of both manifests are validated to stay inside the project root.

### Deviations from Plan

None.

### Dependencies Added

None.

### Developer Notes

`AGENTS.md` deselected on upgrade is left as is with its record. `--force` on upgrade also replaces modified managed files.
