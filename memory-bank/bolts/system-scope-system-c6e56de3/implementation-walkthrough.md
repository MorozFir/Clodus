---
stage: implement
bolt: system-scope-system-c6e56de3
created: 2026-12-16T14:30:00Z
---

## Implementation Walkthrough: system-scope

Status: approved by coordinator (autonomous).

### Summary

System-level install, upgrade and uninstall handlers of the installer package. They put the `aidlc-*` tools on PATH,
install the `clodus` binary, register MCP servers through `clodus setup`, install gitleaks through the OS package
manager and record every change with its prior state in `$XDG_DATA_HOME/clodus/install-record.json`.

### Structure Overview

Four modules under `integrations/installer/src/system/`: shared types and exit codes, a runner interface with its
real implementation, the install record store, and the command handlers. Every OS side effect (child processes,
PATH lookup, downloads) goes through the injectable runner; confirmation, output, directories, environment, version
and platform are injectable as well. Handlers are not wired into `src/cli/main.ts` (owned by the doctor bolt) and
there is no `src/system/index.ts`.

### Completed Work

- [x] `integrations/installer/src/system/types.ts` - exit codes, runner interface, options, install record schema.
- [x] `integrations/installer/src/system/runner.ts` - real runner: spawn, PATH lookup, fetch download.
- [x] `integrations/installer/src/system/record.ts` - read, atomic write and delete of the record.
- [x] `integrations/installer/src/system/commands.ts` - install, upgrade, uninstall handlers.
- [x] `integrations/installer/test/system/system.test.ts` - handler tests over a fake runner and temp directories.
- [x] `integrations/installer/test/system/vitest.config.ts` - config of the system tests without the package build.

### Key Decisions

- **Tools copied to the data directory and linked**: `<dataDir>/tools` holds a copy of the packed tools and
  `<binDir>/aidlc-*` are symlinks to it, so PATH entries survive the removal of the npx cache.
- **Checksum before any write**: the release archive is downloaded, verified and listed for unsafe paths before the
  first change, so exit code 5 leaves the system untouched.
- **Record written after every step**: a failed run leaves a record that matches what was changed.
- **Prior state**: a foreign file at a tool path is kept and not recorded; a foreign `clodus` binary is moved to
  `<dataDir>/backup` and restored on uninstall; a pre-existing package is recorded as kept; an MCP registration
  detected before registration (`clodus setup --check`, exit 0) is recorded as pre-existing.
- **Uninstall of MCP**: `clodus setup --yes` is re-run with only the pre-existing clients and no managed SearXNG.
- **Exit codes**: 0 ok, 1 error, 2 usage, 3 missing prerequisite, 4 unsupported platform, 5 checksum, 6 no record,
  7 declined confirmation (aligned with `scripts/install.sh`).

### Deviations from Plan

None.

### Dependencies Added

None.

### Developer Notes

Public handlers of `src/system/commands.ts`, each takes a plain options object and returns a numeric exit code:
`systemInstall(opts)`, `systemUpgrade(opts)` (exit 6 without a record), `systemUninstall(opts)`. Options (all
optional): `yes`, `dryRun`, `fromSource`, `sourceDir`, `clients`, `searxng`, `gitleaks`, `providers`, `binDir`,
`dataDir`, `env`, `runner`, `confirm`, `out`, `err`, `toolsDir`, `version`, `releaseBaseUrl`, `platform`, `arch`,
`nodeVersion`, `isRoot`. Defaults: `binDir` from `CLODUS_BIN_DIR` or `$HOME/.local/bin`, `dataDir` from
`$XDG_DATA_HOME/clodus`, clients `claude`, gitleaks installed, tools from `dist/tools` of the package.

Known limits (deferred): no verified-download fallback for gitleaks when no package manager exists (exit 3 with an
instruction); the pre-existing MCP registration probe relies on the exit status of `clodus setup --check` and may
report false for a foreign registration when another component of the check fails; `scripts/install.sh` is
unchanged; the `--from-source` flow needs `sourceDir` from the caller.
