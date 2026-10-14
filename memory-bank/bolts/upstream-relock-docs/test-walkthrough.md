---
stage: test
bolt: upstream-relock-docs
created: 2026-10-11T23:57:00Z
---

## Test Report: upstream-relock

### Summary

- **Tests**: documentation-only bolt; no automated tests added or run (full suite run excluded by the task)
- **Coverage**: n/a

### Test Files

None.

### Acceptance Criteria Validation

- ✅ **Both files describe the procedure, the acceptance rules and the human-only form with identical content**: subsection 7.4, the lock kind row and the section 12 list exist in both files; tables have the same rows and columns; commands, fields and messages match.
- ✅ **Known limitations list the deferred findings**: four rows (guard, ref ancestry, removals, pathspecs) in both files.
- ✅ **No files outside the owned paths and the bolt records change**: `git diff --stat` lists only the two guide files and `memory-bank/` records.
- ✅ **Statements match the merged code**: checked against `createUpstreamLock`, `existedBefore`, `blobAt` (`lock.ts`), `runUpstreamLock`, `resolveCommit`, `runLock` (`commands-gates.ts`), `runResume` (`commands-control.ts`, tamper escalation resumes to `implementing`) and `humanOnlyCommand` (`bash-rules.ts`).

### Issues Found

None.

### Notes

Checkpoints of the three stages were approved by the recommended option, approver Egor Morozov (full automation policy).
