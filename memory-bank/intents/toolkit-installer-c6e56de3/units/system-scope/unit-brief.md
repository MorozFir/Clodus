---
unit: system-scope
intent: toolkit-installer-c6e56de3
phase: inception
status: complete
unit_type: cli
default_bolt_type: simple-construction-bolt
created: 2026-12-16T13:40:00.000Z
updated: 2026-12-16T13:40:00.000Z
---

# Unit Brief: system-scope

## Purpose

System installation, upgrade and uninstall with a system install record under `$XDG_DATA_HOME/clodus/`.

## Scope

`integrations/installer/src/system/`; reuses `scripts/install.sh` logic for the binary and `clodus setup` for MCP registration.

## Assigned Requirements

FR-2, FR-4, FR-8

## Dependencies

installer-package

## Stories

- system-install (Must)
- system-uninstall (Must)

Bolt type: `simple-construction-bolt` (developer decision 2026-12-16, overrides CLAUDE.md section 7 for this intent).
