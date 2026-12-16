---
id: system-uninstall
unit: system-scope
intent: toolkit-installer-c6e56de3
status: complete
priority: must
created: 2026-12-16T13:40:00.000Z
assigned_bolt: system-scope-system-c6e56de3
implemented: true
---

# Story: system-uninstall

Requirement: FR-8

## User Story

As the developer, I want `clodus uninstall` to remove exactly what the installer put into the system, so that the machine returns to its prior state.

## Acceptance Criteria

- [ ] **AC-1**: Removal follows the system install record only; without a record the command exits with a distinct code and removes nothing.
- [ ] **AC-2**: The `aidlc-*` tools, the `clodus` binary and data directory, the MCP registrations added by the installer and the packages it installed are removed.
- [ ] **AC-3**: A package present before the install, a foreign MCP entry or a file changed after the install is kept and reported.
- [ ] **AC-4**: Privileged removals are shown and confirmed; `--dry-run` prints the removal plan; project files in repositories are not touched; the record is deleted last.
