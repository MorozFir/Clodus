---
stage: test
bolt: verification-gates-hooks
created: 2026-10-06T03:34:00Z
---

## Test Report: verification-gates-hooks

### Summary

- **Tests**: 511 hook tests in 12 files (`src/hook/*.test.ts`) pass; 1745/1745 in the workspace (77 files)
- **Coverage**: `src/hook` 96.02% statements, 89.40% branches, 98.63% functions; workspace 95.41% statements, 89.63% branches, 99.07% functions (thresholds 80/75; lowest hook modules: `subagent-stop.ts` 92.67% lines, `bash-rules.ts` 94.37%, `worktree.ts` 94.87%)
- **Checks**: `npm run check -w integrations/specsmd` exit 0 (typecheck, eslint with zero warnings, prettier check, vitest with coverage); `node integrations/specsmd/dist/bin/aidlc-sync.js verify` exit 0 (drift 0)
- **Test-first evidence**: before the implementation 488 of 491 hook tests failed (`Error: not implemented`, or the stub exit code 1 in the spawn tests); the 3 that passed check the fixture coverage table, the usage exit code and a loose latency bound. A later round of 13 tests for more write-like commands failed for the missing detection and passed after the guard was extended. Two test defects were corrected without changing their intent: a `join()` call that collapsed `..` before the unit under test saw it (`worktree.test.ts`) and a mistyped backslash in a template literal (`shell.test.ts`); no test was deleted or weakened
- **Latency** of the built hook: p95 154-166 ms with Node startup (budget < 300 ms), see `implementation-walkthrough.md`

### Test Files and Acceptance Criteria

| Story | Criterion | Evidence |
|-------|-----------|----------|
| phase-write-guard-hook | AC-1 no active bolt: any write allowed with no output | `pre-tool-use.test.ts` "no active bolt (AC-1, design 9.1.7)"; fixtures `pre-no-active-bolt-write`, `pre-final-bolt-write`; `active.test.ts` (final phases are not active) |
| | AC-2 `Edit` of a test in `implementing` denied, reason names the conflict command | `path-rules.test.ts` "locked tests (AC-2)" (every phase except the two test phases); `pre-tool-use.test.ts` "denies Edit of a test in implementing and names the conflict command (AC-2)"; fixture `pre-edit-test-implementing` |
| | AC-3 `Write` of a production file that is not a stub in `test-authoring` denied | `path-rules.test.ts` "production files in test phases (AC-3)"; `pre-tool-use.test.ts` "(AC-3)"; fixtures `pre-write-production-test-authoring`, `pre-write-stub-test-authoring` |
| | AC-4 `state.json`, `findings.json`, `test-lock.json`, `conflicts.json`, `gates/**` denied with `managed by aidlc-gate` | `path-rules.test.ts` "managed verification files (AC-4)" (all 12 phases); `pre-tool-use.test.ts` "(AC-4)"; fixtures `pre-write-managed-{state,findings,test-lock,conflicts,gates}` |
| | AC-5 verifier writes its own `round-<r>/<role>.json` in `verifying`, any other path denied | `path-rules.test.ts` "round outputs of read-only roles (AC-5)" (roles, rounds, phases, refuter verdict paths, lenses); `pre-tool-use.test.ts` "lets a verifier write its own report and nothing else (AC-5)"; fixtures `pre-verifier-own-output`, `pre-verifier-other-path` |
| | AC-6 `cwd` in a work tree: that work tree's memory-bank is used, not `CLAUDE_PROJECT_DIR` | `pre-tool-use.test.ts` "worktree resolution (AC-6)" (session directory without bolt, `cwd` in a sub-directory, `CLAUDE_PROJECT_DIR` ignored); `hook-spawn.test.ts` "denies a test edit; cwd of the process is not the work tree, cwd of the input is"; fixture `pre-worktree-cwd` |
| | EC `..` or symlink into tests canonicalized | `worktree.test.ts` "resolveReal", "relativeToRoot" (link before `..`, symlink loop, outside root); `pre-tool-use.test.ts` "path canonicalization" (directory link, file link, link to `state.json`); fixture `pre-dotdot-path` |
| | EC several active bolts: most restrictive wins | `pre-tool-use.test.ts` "several active bolts"; `bash-rules.test.ts` "applies the most restrictive of several active bolts" |
| | EC internal error with an active bolt fails closed for writes | `pre-tool-use.test.ts` "failure policy (design 6.5)"; `hook-cli.test.ts` "denies write tools and exits 0 when an internal error happens with an active bolt" |
| | EC `NotebookEdit` and `MultiEdit` follow `Edit` | `pre-tool-use.test.ts` "applies the same rules to MultiEdit", "applies the rules to NotebookEdit through notebook_path"; fixtures `pre-multiedit-test`, `pre-notebookedit-test` |
| bash-command-guard-hook | AC-1 `bolt-complete.cjs <id>` denied with the failing conditions while `complete-check` fails | `bash-rules.test.ts` "completion gate for bolt-complete.cjs (AC-1)" (real loop state in `verifying`; 6 command variants; allowed when every condition holds in `reporting` with CP-C; invalid state denies); fixture `pre-bash-complete-fails` |
| | AC-2 inside a role run, `checkpoint`, `finding accept`, `resume`, `abort`, `conflict resolve` denied | `bash-rules.test.ts` "human-only gate commands inside a role run (AC-2)" (11 forms incl. path, `node ...gate.js`, options before the sub-command, wrapped; main session allowed; `conflict`, `status`, `expect`, `red`, `green` allowed); fixtures `pre-bash-role-run-checkpoint`, `pre-bash-main-checkpoint` |
| | AC-3 in `implementing`, writes to a test path denied (`>`, `tee`, `sed -i`, `rm`, `mv`, `cp`, `git checkout --`, `git restore`, `git stash`, `git reset --hard`, `git apply`, `patch`) | `bash-rules.test.ts` "write-like commands against tests (AC-3)": 49 denied command lines, 11 tree-wide forms and 36 allowed ones (read forms, production paths, `/dev/null`, `git stash list`, `git apply --check`, text inside quotes or heredocs); tree-wide commands in 5 phases; fixtures `pre-bash-redirect-test`, `pre-bash-git-stash` |
| | AC-4 read-only role: `npm install` denied; `git diff`, `rg`, profile test commands, `aidlc-gate status` allowed | `bash-rules.test.ts` "read-only roles (AC-4)": 23 allowed and 31 denied command lines, the same list for four roles, profile `test`/`test_selected` prefix matching, workers and main session unrestricted; fixtures `pre-bash-auditor-{npm-install,git-diff,gate-status}` |
| | AC-5 no active bolt: any command allowed | `bash-rules.test.ts` "no active bolt (AC-5) and unrelated commands"; fixture `pre-bash-no-active-bolt` |
| | EC `bash -c`, `eval`: inner string inspected once; unparsable denied for read-only roles, allowed with a warning otherwise | `shell.test.ts` "wrappers"; `bash-rules.test.ts` ("treats an unparsable command as allowed with a warning for a worker", wrapped forms in the allowlist and write lists); fixtures `pre-bash-unparsable-{worker,verifier}` |
| | EC interpreter one-liners not detected (documented) | `bash-rules.test.ts` "allows interpreter one-liners, which are not detected (documented limit)"; fixture `pre-bash-interpreter-oneliner` |
| | EC `bolt-complete.cjs` of a non-verified bolt allowed | `bash-rules.test.ts` "allows the script for a bolt that has no verified state"; fixture `pre-bash-complete-upstream-bolt` |
| verifier-output-stop-hook | AC-1 missing output: `decision: block` with the expected path | `subagent-stop.test.ts` "blocks with the expected path when the output file is missing (AC-1)"; "output derived from role and round"; fixture `stop-role-missing-output` |
| | AC-2 invalid output: block with the validator errors | `subagent-stop.test.ts` "(AC-2)", non-JSON file, other bolt/round/tree/base commit, missing `ac_verdicts`, refuter verdict errors |
| | AC-3 second stop still invalid: allow and mark the role `failed` | `subagent-stop.test.ts` "allows the second stop that is still invalid and marks the role failed (AC-3)"; "lets ingest continue with a role the hook marked failed" (real `aidlc-gate ingest` reports `failed_roles`) |
| | AC-4 valid output: allow | `subagent-stop.test.ts` "allows a valid output and leaves the state untouched (AC-4)" |
| | AC-5 worker role: allow | `subagent-stop.test.ts` "other callers and states (AC-5)"; fixture `stop-role-worker` |
| | EC unknown `agent_type` allowed; parallel verifiers tracked by `agent_id`; `stop_hook_active` honored | `subagent-stop.test.ts` "allows an unknown or missing agent type", "tracks two parallel verifiers of the same role by their own agent ids", "honors stop_hook_active"; fixture `stop-role-unknown-type` |
| session-resume-context-hook | AC-1 active bolt in an automatic phase: block once per phase entry with the next command | `session.test.ts` "stop (AC-1, AC-2, AC-4)": five automatic phases, command named per phase, re-entry blocks again, state stays readable by `aidlc-gate status`; fixture `stop-main-verifying` |
| | AC-2 `awaiting-human` (and every non-automatic phase): allow | `session.test.ts` "allows a stop in phase ... without touching the state"; fixture `stop-main-awaiting-human` |
| | AC-3 `SessionStart` returns `additionalContext` with bolt id, phase, round, open load-bearing count, next step | `session.test.ts` "session-start (AC-3, AC-4)" (real ledger with a confirmed finding, count 1; sources `compact`, `resume`, `clear`, `startup`); fixture `session-start-compact` |
| | AC-4 no active bolt: allow / no output | `session.test.ts`; fixtures `stop-main-no-bolt`, `session-start-no-bolt` |
| | EC deliberate second stop allowed (block once) | `session.test.ts` "blocks once in phase ...", "allows when stop_hook_active is set and writes nothing"; fixture `stop-main-hook-active` |
| | EC unreadable state: allow and log to stderr | `session.test.ts` "allows and logs when the state is unreadable", "returns null and logs when the only state is unreadable" |

Further coverage: `hook-cli.test.ts` (usage, exit codes 0 and 1, never 2, stdin handling, internal errors), `hook-spawn.test.ts` (built hook through the launcher: deny, allow, stop, subagent stop,
session start, invalid stdin), `shell.test.ts` (property: the parser never throws), `worktree.test.ts` (property: path resolution never throws), `active.test.ts` (degraded views),
`input.test.ts`, `output.test.ts`.

### Test Types

| Type | Where |
|------|-------|
| Unit | one file per module in `src/hook/` |
| Property (`fast-check`) | `shell.test.ts` (no throw on arbitrary and shell-shaped text), `worktree.test.ts` (no throw on arbitrary segments) |
| Contract | `hook-cli.test.ts` over `testdata/verification-gates-hooks/contract/*.json` (39 fixtures: story reference, bolt states, input, expected stdout/exit) |
| Process | `hook-spawn.test.ts` (compiled entry through the launcher, process `cwd` outside the work tree) |
| Integration with the gate | `bash-rules.test.ts`, `subagent-stop.test.ts`, `session.test.ts` build real loop states with the `aidlc-gate` test project (init, red, lock, green, expect, ingest, tally) |

### Known Gaps

- The Bash guard is a heuristic by design; the tests document what is not detected (interpreter one-liners) but cannot prove absence of bypasses.
- The latency budget is measured by hand (see the implementation walkthrough); `hook-spawn.test.ts` asserts only a loose bound to stay stable on loaded machines.
- `.claude/settings.json` wiring is not exercised here (bolt `verified-bolt-type-wiring` owns it).
