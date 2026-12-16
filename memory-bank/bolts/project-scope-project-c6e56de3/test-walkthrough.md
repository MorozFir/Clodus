---
stage: test
bolt: project-scope-project-c6e56de3
created: 2026-12-16T14:45:00Z
---

## Test Report: project-scope

### Summary

- **Tests**: 23/23 passed
- **Coverage**: not measured (targeted run per the validation policy; the full suite and coverage belong to integration)

Commands, run in `integrations/installer`: `npx vitest run test/project` (23 passed, 1 file), `npm run typecheck --prefix integrations/installer` (clean), `npm run lint --prefix integrations/installer` (clean). `TMPDIR` could not be exported under the permission profile, so temp git repositories were created under the default temp directory of the system (`/tmp`), each removed after its test. Test report approved by coordinator (autonomous).

### Test Files

- [x] `integrations/installer/test/project/project.test.ts` - install, upgrade, gitignore block and manifest path safety, on temp git repositories with a fixture template set and with the real template set.

### Acceptance Criteria Validation

- ✅ **project-install AC-1**: files written in a git repository; exit code 20 outside one, nothing written.
- ✅ **project-install AC-2**: differing managed file kept and reported, `--force` overwrites; seed only when absent; overlay directory not written.
- ✅ **project-install AC-3**: manifest written, verified not ignored with `git check-ignore`; `AGENTS.md` only with `codex`.
- ✅ **project-install AC-4**: repeated install prints `no changes`, manifest bytes and mtime unchanged.
- ✅ **project-upgrade AC-1**: unmodified managed file replaced; modified kept with a `diff -u` command.
- ✅ **project-upgrade AC-2**: removed template files deleted only when unmodified; manifest version and hashes updated.
- ✅ **project-upgrade AC-3**: `--dry-run` prints `would ...` lines, no file changes.
- ✅ **gitignore-block AC-1**: one block with required entries, install manifest not ignored.
- ✅ **gitignore-block AC-2**: only block content rewritten; outside lines kept; no duplicate; unterminated block is an error.

### Issues Found

None.

### Notes

CLI wiring (`--force`, `--dry-run`, `--client` parsing, templates root resolution) is left to the doctor bolt.
