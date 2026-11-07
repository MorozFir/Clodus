---
stage: implement
bolt: worker-launch-hardening-6d7e2dab
created: 2026-11-06T21:05:00Z
---

# Implementation Notes - worker-launch

## Summary

The completion profile and brief use the absolute coordinator script path, installation completeness uses a marker,
and gate child processes discard inherited worker settings. The fix pass connects the readiness runner to the public
launch command and the construction skill. Readiness failures return exit 3 naming the terminal before task dispatch.

## Files Changed

- [x] `integrations/specsmd/src/run/profile.ts` - completion permission uses the absolute coordinator script.
- [x] `integrations/specsmd/src/run/brief.ts` - completion instructions name the same absolute script.
- [x] `integrations/specsmd/src/run/launch-wait.ts` - readiness process timeout is 600000 ms, above the 300000 ms wait.
- [x] `integrations/specsmd/src/run/launch.ts` - executes terminal creation, JSON readiness wait and dispatch in order,
  substitutes the terminal handle, reports readiness failures and returns an optional dispatch id from JSON output.
- [x] `integrations/specsmd/src/run/start-install.ts` - records installation only after successful npm installation.
- [x] `integrations/specsmd/src/run/start.ts` - launches an active prepared two-step Orca run using its recorded
  worktree, model and effort. It rejects worker callers before reads or process execution, unsuitable backends,
  dispatched runs, absent run files and unregistered worktrees. Successful dispatch records its actual dispatch id
  in the existing run entry; it creates no run entry, worktree, install or resume event.
- [x] `integrations/specsmd/src/run/cli.ts` - exposes the public launch command with text and JSON output.
- [x] `integrations/specsmd/src/gate/tests/run-step.ts` - removes inherited worker and client session variables.
- [x] `integrations/specsmd/src/gate/tests/run-tests.ts` - applies the same child environment to test commands.
- [x] `.specsmd/aidlc/skills/construction/bolt-start.md` - directs two-step starts through the public launch command;
  preserves single-step handling and the documented 600000 ms command timeout.

## Decisions

- Reuse the prepared active run directly. Calling resume would close the previous run and add an unnecessary entry.
- Preserve the prepared model and effort rather than resolving a potentially changed assignment at dispatch time.
- Request JSON for both readiness and public dispatch. The shared builder retains its existing dispatch argument
  contract; the public command adds the JSON dispatch option and requires a usable dispatch id before recording it.
- Record the dispatch id rather than the terminal handle because finish and usage lookup consume dispatch handles.
- Keep legacy single-step launches in the skill; the public readiness command accepts only prepared two-step runs.
- Keep the installation marker inside node_modules so reinstalling or deleting dependencies invalidates it.
- Keep existing error classification: any unsatisfied or unsuccessful readiness wait is a terminal-naming refusal.

## Deviations

- The public launch entry point and skill wiring implement the explicitly approved fix for f-5a73a638896b.
- The JSON readiness correction also addresses the technical cause reported by f-c3112bb97bed. That finding was not
  selected by the gate; this implementation does not change its disposition.
- The coordinator recorded `worker-launch-public-command.patch` through the supported patch command because that
  command is outside the worker permission profile. Verification passed: pristine 66 files, all patches ok, drift 0.

## Conflicts Raised

None

## Green Gate

- Last green report: `verification/gates/green-1-2.json`, exit 0, epoch 3, reviewed tree
  `7b472e5f2ecead8131485e993d85c8d492796623`. Changed lines 190/199 = 0.9548; changed branches 46/52 = 0.8846.
  Build, typecheck, lint, full tests, stability and tamper checks passed; no failing or flaky tests.
  The gate marked selected finding `f-5a73a638896b` FIXED and returned phase `reporting`.
- Fix-pass green attempt 1 (`verification/gates/green-1-1.json`) failed only changed-branch coverage:
  29/42 = 0.6905 against 0.75. Changed-line coverage passed: 169/199 = 0.8492 against 0.8.
  Build, typecheck, lint, full tests, three stability runs of 19 mapped tests and test-lock verification passed.
- The coordinator resolved procedural conflict `c-db4b40613cff` as `test-wrong` by recommendation. The separate test
  author added 13 public refusal tests without modifying the original five repro tests or production guards.
  All 18 public command tests, focused lint and typecheck passed before the epoch-3 amendment lock.
- Focused launch, public launch, readiness and start tests: 66 passed. Package typecheck, lint and build passed.
  Changed TypeScript files pass the formatting check. No tests or verification files were changed in this fix.

## Dependencies Added

None

## Developer Notes

- Execution model: unknown. Execution effort: unknown. Continuation follows the developer-approved runtime migration
  decision dated 2026-11-07, separately from historical frozen assignments, which remain unchanged.
- Existing completion hints with relative paths and completion paths containing spaces remain follow-up work.
- A successful dispatch without a usable dispatch id is reported with the terminal and requires inspection before retry.
- Stage commit `9647e777` includes the implementation and patch alongside the epoch-3 test amendment because
  `aidlc-git commit` collects all changed owned paths. The subsequent implementation commit records green evidence.
