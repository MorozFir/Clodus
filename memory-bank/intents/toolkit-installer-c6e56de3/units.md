---
intent: toolkit-installer-c6e56de3
phase: inception
status: approved
created: 2026-12-16T13:30:00Z
updated: 2026-12-16T13:30:00Z
---

# Units: toolkit-installer-c6e56de3

## Requirement-to-Unit Mapping

- **FR-1**: npm package → `installer-package`
- **FR-2**: system scope installation → `system-scope`
- **FR-3**: project scope installation → `project-scope`
- **FR-4**: upgrade → `project-scope` (project files), `system-scope` (system part)
- **FR-5**: project and personal settings → `settings-overlay` (overlay loader, key classification),
  `project-scope` (`.gitignore` block)
- **FR-6**: first master agent activation → `first-run-setup`
- **FR-7**: doctor → `doctor`
- **FR-8**: system scope uninstall → `system-scope`
- Documentation (NFR, CLAUDE.md section 6) → `installer-docs`

## Units

### installer-package
- **Purpose**: npm package `clodus` with the `clodus` Node front end, the built `aidlc-*` tools and the project
  template set; a template manifest declares which repository files are toolkit files and their target paths.
- **Assigned Requirements**: FR-1
- **Dependencies**: none
- **Interface**: `npx clodus <install|upgrade|doctor|uninstall>`; template manifest; package `bin` and `files`.

### system-scope
- **Purpose**: system installation, upgrade and uninstall: `aidlc-*` on PATH, `clodus` binary (release with checksum
  or source build), MCP registration through `clodus setup`, external tools through the OS package manager, system
  install record under `$XDG_DATA_HOME/clodus/`, removal strictly from that record.
- **Assigned Requirements**: FR-2, FR-4 (system part), FR-8
- **Dependencies**: installer-package
- **Interface**: `clodus install --scope system`, `clodus uninstall`, `--yes`, `--dry-run`, `--from-source`, exit codes.

### project-scope
- **Purpose**: writing the project files from the template set, conflict handling, project install manifest with
  hashes, upgrade with local-modification detection, idempotent `.gitignore` block.
- **Assigned Requirements**: FR-3, FR-4 (project part), FR-5 (`.gitignore`)
- **Dependencies**: installer-package
- **Interface**: `clodus install --scope project`, `clodus upgrade`, `--force`, manifest file format.

### settings-overlay
- **Purpose**: one loader that applies `memory-bank/<name>.local.yaml` over `memory-bank/<name>.yaml` for `git.yaml`,
  `execution.yaml`, `autonomy.yaml` (generalising the existing `model-selection.local.yaml` handling) and a key
  classification (project, personal, both) enforced on load.
- **Assigned Requirements**: FR-5
- **Dependencies**: none
- **Interface**: overlay loader used by `aidlc-git`, `aidlc-run`, `aidlc-models`; error on a project-only key in a
  personal file.

### doctor
- **Purpose**: `clodus doctor [--fix]`: checks system tools and versions against the records, hooks, MCP registration,
  `.gitignore` block, settings validity; prints a repair command per failure; applies unprivileged repairs.
- **Assigned Requirements**: FR-7
- **Dependencies**: system-scope, project-scope, settings-overlay
- **Interface**: `clodus doctor [--json] [--fix]`, check ids, exit codes.

### first-run-setup
- **Purpose**: master agent activation detects missing project setup and missing personal setup separately; project
  questions write committed files through `project-init`, personal questions write only personal files; runs doctor.
- **Assigned Requirements**: FR-6
- **Dependencies**: settings-overlay, doctor
- **Interface**: master agent skills `analyze-context`, `project-init`, new personal setup skill; detection command.

### installer-docs
- **Purpose**: `docs/en/install/`, `docs/ru/install/`, README files: installation, settings split, upgrade, doctor,
  uninstall.
- **Assigned Requirements**: documentation of FR-1..FR-8
- **Dependencies**: all other units
- **Interface**: documentation only.
