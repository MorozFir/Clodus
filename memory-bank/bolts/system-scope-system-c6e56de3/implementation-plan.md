---
stage: plan
bolt: system-scope-system-c6e56de3
created: 2026-12-16T14:00:00Z
---

## Implementation Plan: system-scope

Status: approved by coordinator (autonomous).

### Objective

System install, upgrade and uninstall of the toolkit with a system install record under `$XDG_DATA_HOME/clodus/`,
exposed as command handlers of `integrations/installer/src/system/commands.ts` (the CLI wiring belongs to the later
doctor bolt).

### Deliverables

- `src/system/types.ts`: exit codes, options, injectable runner interface, install record type.
- `src/system/runner.ts`: real runner (spawn, PATH lookup, fetch download).
- `src/system/record.ts`: read, atomic write and delete of the record.
- `src/system/commands.ts`: `systemInstall`, `systemUpgrade`, `systemUninstall`.
- `test/system/*.test.ts` with a fake runner and temp directories.

### Dependencies

- installer-package: built tools in `dist/tools/bin/aidlc-*.js` and the package version.
- `clodus setup` (Go binary) for MCP registration; `scripts/install.sh` logic for the binary (release layout,
  checksum file, exit codes).

### Technical Approach

- Tools are copied to `<dataDir>/tools` and linked as `<binDir>/aidlc-*`; no sudo.
- Binary: release archive `clodus_<os>_<arch>.tar.gz` with `checksums.txt` verified before anything is written, or
  `go build` with `--from-source`; archives are unpacked through `tar`.
- MCP: `clodus setup --yes --source <dataDir> --clients ... --searxng none|managed`.
- External packages: apt, dnf, brew; every command printed and confirmed (`--yes` confirms all).
- Record is written after each completed step with the prior state; repeated install detects the finished steps and
  changes nothing; a newer version refreshes tools, binary and record; uninstall follows the record only and the
  record is deleted last.
- Exit codes: 0 ok, 1 error, 2 usage, 3 missing prerequisite, 4 unsupported platform, 5 checksum, 6 no record,
  7 declined.
- Deferred: verified-download fallback for gitleaks when no package manager exists.

### Acceptance Criteria

- [ ] system-install AC-1..AC-5
- [ ] system-uninstall AC-1..AC-4
