---
stage: test
bolt: doctor-checks-c6e56de3
created: 2026-12-16T22:00:00Z
---

## Test Walkthrough: doctor

### Summary
18 doctor tests and 17 CLI wiring tests were added; the targeted run of `test/doctor` and `test/cli` passes
(6 files, 71 tests). Typecheck and eslint of the installer package pass.

### Test Files

- [x] `integrations/installer/test/doctor/doctor.test.ts` - system checks through a fake runner and a temporary
  installation, project checks in a temporary git repository, text and JSON output, `--fix` repairs, privileged and
  locally modified cases reported only.
- [x] `integrations/installer/test/cli/wiring.test.ts` - scope handling, exit codes, option parsing and usage errors with
  fake handlers; existing `cli.test.ts` (help, version, unknown subcommand) still passes.

### Acceptance Criteria Validation

- ✅ doctor-checks AC-1: record, version, tools, PATH, binary, MCP, manifest, files, hooks, gitignore block, project and
  personal settings are each covered by a pass or fail case.
- ✅ doctor-checks AC-2: id, cause and repair in text output; exit 0 only when all pass; `--json` is one object.
- ✅ doctor-fix AC-1: system reinstall, missing managed file and gitignore block repaired, checks re-run.
- ✅ doctor-fix AC-2: unwritable directories (privileged), modified managed file and broken block markers are only
  reported.
- ✅ CLI wiring: install, upgrade, uninstall, doctor dispatch; project exit code 20 outside a repository.

### Commands

- `npx vitest run test/doctor test/cli` in `integrations/installer`: 6 files, 71 tests passed (the global setup builds
  the package once).
- `npm run typecheck` and `npm run lint` in `integrations/installer`: clean.
- Not run: the full repository suite and the other installer test directories (per the coordinator decision).

### Issues Found
None open. No real system probe is made by any test.
