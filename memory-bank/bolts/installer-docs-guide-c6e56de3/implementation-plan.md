---
stage: plan
bolt: installer-docs-guide-c6e56de3
created: 2026-12-16T21:00:00Z
---

## Implementation Plan: installer-docs

Approved by coordinator (autonomous).

### Objective
Installation documentation in English and Russian, linked from both README files.

### Deliverables
- `docs/en/install/README.md` and `docs/ru/install/README.md`: overview, prerequisites, `clodus install`, what is
  written to the system and the project, upgrade, uninstall, known limitations.
- `docs/en/install/settings.md` and `docs/ru/install/settings.md`: project and personal settings, key table, first run.
- `docs/en/install/doctor.md` and `docs/ru/install/doctor.md`: checks, `--fix`, exit codes.
- `README.md`, `README.ru.md`: Installation section, links, researcher install mention adjusted.

### Dependencies
- Code of the branch: `integrations/installer/src/cli/main.ts`, `src/system/**`, `src/project/**`, `src/doctor/**`,
  `src/templates/manifest.json`, `integrations/specsmd/src/shared/settings-overlay.ts`, the master skills
  `personal-setup.md` and `project-init.md`.

### Acceptance Criteria
- AC-1: both guide trees, same file names and structure, all listed topics covered.
- AC-2: README files show the install command and link the guides; every relative link resolves.

### Technical approach
Options, exit codes and check ids are copied from the code; no runtime tests (documentation only).
