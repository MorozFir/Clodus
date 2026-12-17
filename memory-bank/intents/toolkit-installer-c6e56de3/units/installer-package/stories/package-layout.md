---
id: package-layout
unit: installer-package
intent: toolkit-installer-c6e56de3
status: complete
priority: must
created: 2026-12-16T13:40:00.000Z
assigned_bolt: installer-package-package-c6e56de3
implemented: true
---

# Story: package-layout

Requirement: FR-1

## User Story

As the developer, I want an npm package `clodus` with one `clodus` command, so that the toolkit is installed with `npx clodus install` from any directory.

## Acceptance Criteria

- [ ] **AC-1**: `npm pack -w integrations/installer` produces a tarball that contains the `clodus` bin, the built `aidlc-*` tools and the project templates; no test, coverage or `memory-bank/` runtime state.
- [ ] **AC-2**: `npx clodus --help` lists `install`, `upgrade`, `doctor`, `uninstall`; an unknown subcommand exits with code 2.
- [ ] **AC-3**: The package version is printed by `clodus --version` and is the version written into the install records.
