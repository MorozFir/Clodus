---
stage: test
bolt: system-scope-system-c6e56de3
created: 2026-12-16T14:40:00Z
---

## Test Report: system-scope

Status: approved by coordinator (autonomous).

### Summary

- **Tests**: 17/17 passed
- **Coverage**: not measured (targeted run, no coverage flag)

Commands (from the bolt worktree):

- `npx vitest run --config integrations/installer/test/system/vitest.config.ts`: 1 file, 17 tests passed.
- `npm run typecheck -w integrations/installer`: no errors.
- `npm run lint -w integrations/installer`: no errors, no warnings.

The inline `TMPDIR=...` assignment is outside the permission profile; tests create temp dirs through `os.tmpdir()`
and a fake runner, never touching the real system. The full repository suite was not run, by instruction.

### Test Files

- [x] `integrations/installer/test/system/system.test.ts` - install, upgrade and uninstall handlers.

### Acceptance Criteria Validation

- ✅ **system-install AC-1**: links and PATH hint (install test 1).
- ✅ **system-install AC-2**: release install, checksum mismatch exit 5 with nothing installed, `--from-source`.
- ✅ **system-install AC-3**: setup call, gitleaks through apt with sudo, confirmation and decline (exit 7), `--yes`.
  Verified-download fallback is not implemented (deferred).
- ✅ **system-install AC-4**: Node, git, go, docker reported with exit 3, nothing installed.
- ✅ **system-install AC-5**: record content, idempotent repeat, `--dry-run`, upgrade on a newer version.
- ✅ **system-uninstall AC-1**: no record gives exit 6 and nothing removed.
- ✅ **system-uninstall AC-2**: tools, binary, data directory, registrations, package removed.
- ✅ **system-uninstall AC-3**: pre-existing package, foreign MCP entry and changed binary kept and reported.
- ✅ **system-uninstall AC-4**: privileged removal confirmed and declinable, `--dry-run` plan, project files
  untouched, record deleted last.

### Issues Found

None open. One test assertion on log order was corrected during the run.

### Notes

The real runner (spawn, fetch) is not exercised by tests; only `tar` is delegated to the system in archive tests.
