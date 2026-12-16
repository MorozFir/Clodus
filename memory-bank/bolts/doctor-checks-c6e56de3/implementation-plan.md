---
stage: plan
bolt: doctor-checks-c6e56de3
created: 2026-12-16T21:00:00Z
---

## Implementation Plan: doctor

### Objective
Add `clodus doctor [--json] [--fix]` and wire `install`, `upgrade`, `uninstall` and `doctor` in the CLI front end to the
existing system and project handlers.

### Deliverables
- `integrations/installer/src/doctor/` - checks (`checks.ts`), repairs (`fix.ts`), report formatting (`report.ts`),
  command handler (`commands.ts`), shared types (`types.ts`).
- `integrations/installer/src/cli/main.ts` - argument parsing and dispatch; `--help`, `--version`, unknown-subcommand
  behavior unchanged.
- Tests: `test/doctor/doctor.test.ts`, extension of `test/cli/cli.test.ts` for the wiring.

### Dependencies
- `src/system/record.ts`, `src/system/types.ts` (Runner, EXIT), `src/system/commands.ts` (TOOL_NAMES, systemInstall,
  systemUpgrade, systemUninstall).
- `src/project/install-manifest.ts`, `src/project/gitignore.ts`, `src/project/commands.ts` (PROJECT_EXIT),
  `src/project/engine.ts` (assertGitRepository, upgradeProject).
- `yaml` for settings validity. The overlay loader of `integrations/specsmd` is outside the `rootDir` of the installer
  package, so the project-only key rule is applied locally (key table copied, noted as a deferred deduplication).

### Technical Approach
- Check ids: `system.record`, `system.tools`, `system.binary`, `system.mcp`, `project.manifest`, `project.files`,
  `project.hooks`, `project.gitignore`, `project.settings`, `project.personal-settings`. Each returns
  `{id, ok, skipped?, cause?, repair?}`. System checks are skipped (not failed) never; absent record fails with the
  repair `clodus install --scope system`. Project checks are skipped outside a git repository.
- Probes go through the injectable `Runner` (`which`, `run`); versions come from the record, tool links via `lstat`.
- Exit code: 0 when all checks pass, 1 otherwise; `--json` prints one object `{ok, checks[]}`.
- `--fix`: reinstall tools (`systemUpgrade`-style reinstall via injected callbacks), rewrite unmodified managed files
  (`upgradeProject` without force keeps modified files), rewrite the `.gitignore` block; re-run the checks; privileged
  repairs and locally modified files are only reported.
- CLI: hand-written option parser; `main` becomes async; scope `all` runs system then project (project only when cwd
  is in a git repository); `--scope project` outside git returns 20; `uninstall` never touches project files.
  `templatesRoot` = `<package>/dist/templates`, `sourceDir` = repository root (two levels above the package) for
  `--from-source`.

### Acceptance Criteria
- [ ] doctor-checks AC-1: all listed checks exist and read the real records and files.
- [ ] doctor-checks AC-2: failed check prints id, cause, repair; exit 0 only when all pass; `--json` one object.
- [ ] doctor-fix AC-1: `--fix` performs unprivileged repairs and re-runs checks.
- [ ] doctor-fix AC-2: privileged repairs and locally modified files are only reported.
- [ ] CLI wiring: install/upgrade/uninstall/doctor dispatch with exit codes of the handlers; help/version/unknown
  subcommand unchanged.

Approved by coordinator (autonomous).
