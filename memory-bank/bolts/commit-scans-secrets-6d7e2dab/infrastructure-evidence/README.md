# Native infrastructure selfcheck evidence

These two scripts are copied from the actual tool invocation bodies retained in the conversation. They originally existed only as `node --input-type=module` standard input, not as files. No checks were rerun while saving this evidence. The scripts are preserved separately because their inputs and the helper revisions differed.

Run from repository root using standard input, preserving the original relative-import resolution:

```sh
node --input-type=module < memory-bank/bolts/commit-scans-secrets-6d7e2dab/infrastructure-evidence/native-selfcheck-first.mjs
node --input-type=module < memory-bank/bolts/commit-scans-secrets-6d7e2dab/infrastructure-evidence/native-selfcheck-supplement.mjs
```

These commands are reproduction instructions, not additional executions. Running the saved file by pathname changes relative-import resolution and does not reproduce the original command. Existing built `dist` modules are prerequisites. Both scripts acquire the existing shared lock with the actual execution limits; no suite, Vitest list, or Go test is invoked.

## First invocation: 18 assertions

- Original native command: `node --input-type=module <<'JS'` with the exact body preserved in `native-selfcheck-first.mjs`.
- Execution session: `8388`; initial result chunk `d9c468`, completion chunk `71a69d`.
- Initial call yielded after reported wall time `10.000337146` seconds while waiting for the shared lock; completion poll reported exit code `0` and wall time `0.000011304` seconds. These are tool-call durations, not total run duration.
- No absolute start/completion timestamp, helper content hash, Node version output, or complete intermediate polling log was captured. Do not infer precise timestamps from the later file-save time. This invocation occurred before the later environment update to 2026-11-08.
- Helper module was statically imported before waiting for the lock. Subsequent helper edits while waiting were not loaded by this invocation. It therefore verifies the earlier imported revision, not every later adapter change. No exact revision hash is available.

Actual stdout, exactly as returned on completion:

```text
{"checks":18,"passed":18,"lock":"withTestRunLock","maxParallelRuns":1,"scope":"synthetic report and coverage fixtures; no test suite execution"}
```

Assertion labels below describe the executed callbacks; they are not Vitest/Go test names or independent runner IDs:

1. Empty Go input rejected.
2. Malformed Go JSON rejected.
3. Started test without terminal outcome rejected.
4. Unmapped terminal test name rejected.
5. Dynamic skipped status preserved.
6. Package failure retained with a nonmatching selection regex.
7. Named failure retained.
8. Missing Vitest report shape rejected.
9. Missing Vitest suite assertions rejected.
10. Nested failed Vitest assertion detected.
11. Passing Vitest assertion accepted.
12. Actual basic-block counts converted with inclusive lines and overlap maximum.
13. Invalid coverage mode rejected.
14. Header-only profile rejected.
15. Malformed profile block rejected.
16. Reversed line range rejected.
17. Unsafe hit count rejected.
18. Source outside the measured package rejected.

## Supplement: 24 assertions

- Original native command: `node --input-type=module <<'JS'` with the exact body preserved in `native-selfcheck-supplement.mjs`.
- Execution session: `2779`; initial result chunk `341c0c`, completion chunk `5b0319`.
- Initial call yielded after reported wall time `1.000368541` seconds while waiting for the shared lock; completion poll reported exit code `0` and wall time `0.000013512` seconds. These are tool-call durations, not total run duration.
- No absolute start/completion timestamp, helper content hash, Node version output, or complete intermediate polling log was captured. This invocation occurred before the later environment update to 2026-11-08.
- Helper import occurs inside the lock callback, after acquiring the slot; this differs intentionally from the first invocation. The script includes the later expected-whole-test and diagnostic-retention checks. No exact imported content hash was captured.

Actual stdout, exactly as returned on completion:

```text
{"checks":24,"passed":24,"lock":"withTestRunLock","maxParallelRuns":1,"cleanup":{"outerMs":1500,"innerMs":250,"descendantState":"absent"},"scope":"synthetic report/coverage/process fixtures only; no Vitest/list/Go suite"}
```

Executed callback labels:

1. Empty Go input rejected.
2. Malformed Go JSON rejected.
3. Started test without terminal outcome rejected.
4. Entire expected test missing despite package pass rejected.
5. Unmapped terminal test name rejected.
6. Skipped expected top-level status preserved.
7. Exact dynamic selected name and source retained.
8. Unselected named failure retains package failure scope.
9. Package diagnostics retained in named failed assertion.
10. Missing Vitest report shape rejected.
11. Missing Vitest suite assertions rejected.
12. Nested failed Vitest assertion detected.
13. Passing Vitest assertion accepted.
14. Measured basic-block counts converted with inclusive lines and overlap maximum.
15. Converted `internal/research/guard/secrets.go` path exists in the actual checkout.
16. Invalid coverage mode rejected.
17. Header-only profile rejected.
18. Malformed profile block rejected.
19. Reversed line range rejected.
20. Unsafe hit count rejected.
21. Source outside the measured package rejected.
22. Outer process exits zero after catching inner executor timeout.
23. Recorded grandchild PID is a positive safe integer.
24. Recorded descendant is absent or a zombie; actual observation was `absent`.

## Cleanup evidence boundary

The supplement exercises the existing built shared executor with a synthetic nested Node process: outer timeout 1500 ms, inner timeout 250 ms, a real grandchild process and an actual `/proc/<pid>/stat` observation. The assertion allowed either absence or zombie state; actual stdout records absence. The PID itself and exact timing were not printed, so they are unavailable.

This proves the exercised executor mechanism killed the synthetic descendant before the outer timeout. It does not execute the full mixed adapter, the command-timeout resolver, the gate expiration path, a smaller configured gate timeout, or signal races. The adapter currently derives an 80% budget from the effective timeout resolver and passes remaining budget to the shared executor; that design is source-reviewed here, not claimed as executed full-adapter timeout integration evidence.

These checks do not establish acceptance red, scanner correctness, cross-language parity, real gitleaks behavior, full-suite green, coverage thresholds, or stability. No usage/model metrics were captured or inferred.
