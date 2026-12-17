---
stage: implement
bolt: installer-docs-guide-c6e56de3
created: 2026-12-16T21:20:00Z
---

## Implementation Walkthrough: installer-docs

Approved by coordinator (autonomous).

### Changes
- `docs/en/install/README.md`, `docs/ru/install/README.md`: purpose, prerequisites, `clodus install` options and
  scopes, system install record, project template manifest kinds, `.clodus/install-manifest.json`, `.gitignore`
  block, exit codes 0-7 and 20-21, upgrade, uninstall, known limitations.
- `docs/en/install/settings.md`, `docs/ru/install/settings.md`: project and personal layers, key classification
  table (copied from `settings-overlay.ts`), autonomy level rule, first run (`project-init`, `personal-setup`, clone).
- `docs/en/install/doctor.md`, `docs/ru/install/doctor.md`: options, check ids, `--fix` repair kinds, exit codes.
- `README.md`, `README.ru.md`: Installation section, Documentation entries, researcher install mention points to the
  new flow.
- `docs/en/research/installation.md`, `docs/ru/research/installation.md`: pointer to the new guide.

### Source of truth
Options and usage: `integrations/installer/src/cli/main.ts`; exit codes: `src/system/types.ts`,
`src/project/commands.ts`, `src/doctor/types.ts`; checks: `src/doctor/checks.ts`; manifest kinds:
`src/cli/manifest.ts`, `src/templates/manifest.json`; skills: `personal-setup.md`, `project-init.md`.
