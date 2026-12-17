---
stage: implement
bolt: doctor-checks-c6e56de3
created: 2026-12-16T21:30:00Z
---

## Implementation Walkthrough: doctor

### Summary
Added the doctor module (checks, repairs, report, handler) and replaced the placeholder subcommands of the CLI front
end with real dispatch to the system, project and doctor handlers. Approved by coordinator (autonomous).

### Structure Overview
The doctor produces a flat list of check results with ids; the handler prints them as text or one JSON object, runs
the unprivileged repairs under `--fix` and re-runs the checks. The CLI parses options per subcommand and accepts
injectable handlers so wiring is testable in process.

### Completed Work

- [x] `integrations/installer/src/doctor/types.ts` - check result, options, context and exit codes.
- [x] `integrations/installer/src/doctor/checks.ts` - system checks (record, version, tools, PATH, binary, MCP) and
  project checks (manifest, files, hooks, gitignore block, project and personal settings).
- [x] `integrations/installer/src/doctor/settings-keys.ts` - key classes of the settings files.
- [x] `integrations/installer/src/doctor/commands.ts` - doctor handler, repairs, text report.
- [x] `integrations/installer/src/doctor/repo.ts` - git repository root lookup.
- [x] `integrations/installer/src/doctor/index.ts`, `src/system/index.ts`, `src/project/index.ts` - public entries.
- [x] `integrations/installer/src/cli/main.ts` - argument parsing, scope handling, dispatch, usage text.

### Key Decisions
- **Key table copied**: the installer `rootDir` is `src`, so the overlay loader of the specsmd package cannot be imported.
- **Privileged repairs**: a system repair is reported only when the bin or data directory is not writable.
- **Modified files**: reported with a review hint; only missing managed files are rewritten by `--fix`.
- **Scope all**: outside a git repository or without a project manifest the project step is skipped with a note.
- **Project root**: the git top-level of cwd, so a subdirectory run acts on the repository.

### Deviations from Plan
None.

### Dependencies Added
None.

### Developer Notes
`main` is async and runs only when the file is the process entry point, so tests import it with fake handlers.
