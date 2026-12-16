---
stage: test
bolt: autonomous-guard-hardening-3bf017c1
created: 2026-12-15T21:45:30Z
---

## Test Report: autonomous-guard

### Summary

- **Tests**: new files 17/17 passed; `src/hook` and `src/autonomy` 1553/1596 passed, 43 failed in 6 files
- **Coverage**: not measured
- `typecheck` and `lint`: clean. `prettier --check` not run (outside the worker permission profile). Full suite not
  run; the coordinator runs it at the intent boundary.

### Test Files

- [x] `integrations/specsmd/src/hook/push-mr-expanded-words.test.ts` - hook denials of run-time push-mr words
- [x] `integrations/specsmd/src/autonomy/push-mr-expanded-parity.test.ts` - parity with `decide-allowed`
- [x] `integrations/specsmd/src/hook/autonomy-level-write-guard.test.ts` - native and shell writes of level files

The mapping of criteria to tests is in `vc-02-test-plan.md`.

### Acceptance Criteria Validation

- ✅ **expanded-push-mr-words-denied AC-1..AC-4**
- ✅ **autonomy-level-write-guard AC-1, AC-2, AC-4**
- ❌ **autonomy-level-write-guard AC-3**: manual, not checked (terminal `!` command)

### Issues Found

Failing files: `autonomy-level.test.ts`, `decide-allowed.test.ts`, `bash-rules-autonomy-hook.test.ts`,
`hook-cli.test.ts`, `hook-spawn.test.ts`, `pre-tool-use-mcp-controls.test.ts`. The `autonomy set` failures report the
refusal under `AIDLC_ROLE="worker"`; the sampled hook failures report the worker permission profile. This matches the
known behaviour of these tests in a worker process. It was not compared against the base commit and has to be
confirmed by a run in the coordinator environment.

### Notes

The red gate was stopped when the bolt type changed; the test author observed 17/17 assertion failures before the
implementation.
