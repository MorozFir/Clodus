---
stage: test
bolt: worker-launch-hardening-6d7e2dab
created: 2026-11-06T20:35:00Z
---

# Test Plan - worker-launch

## Summary

Four new test files with 15 tests, plus two tests added to the existing `src/shared/launchers.test.ts`. Edits to
existing assertions: three tests in `src/run/profile.test.ts`, one in `src/shared/launchers.test.ts` and one in
`src/models/cli/launcher.test.ts`. There are no property tests, no manual criteria and no stubs (the plan has no
`stub_files`). All tests compile against existing modules. The one new export, `runOrcaLaunch`, is reached through the
module namespace and checked with `typeof ... === "function"` before the call, so a missing export fails by assertion.
`tsc --noEmit` and `eslint` pass on the tree.

Interfaces the implementation must provide, as the tests define them:

- `run/launch.ts`: `export async function runOrcaLaunch(launch: OrcaLaunch, exec: RunExec): Promise<{ terminal: string }>`.
  It runs `launch.prepare` and reads the handle from `result.terminal.handle` of the JSON that `terminal create --json`
  prints. It then runs `launch.wait` and `launch.argv` with every `{terminal}` replaced by that handle, in this order.
  The `wait` call passes `timeoutMs` greater than `WAIT_TIMEOUT_MS`, because the default process timeout of 120000 ms
  would kill the wait first. A wait that exits non-zero, reports `result.wait.satisfied: false` or is killed by the
  process runner (`ExecTimeoutError`) is a `RunRefusedError` (exit 3). Its message contains
  `waitTimeoutMessage(<handle>)`, and `launch.argv` is not run. On success the function resolves with
  `{ terminal: <handle> }`.
- `.specsmd/aidlc/skills/construction/bolt-start.md`: names the command timeout for running `launch.wait` in
  milliseconds, as "command timeout ... <n> ms" or "<n> ms command timeout" in the same sentence, with
  `n > WAIT_TIMEOUT_MS` (300000). Example: `600000 ms`, the maximum foreground command timeout.
- `run/profile.ts`: the only completion allow rule is
  `Bash(node <input.root>/.specsmd/aidlc/scripts/bolt-complete.cjs <bolt>:*)`. No relative or worktree form remains.
- `run/brief.ts` (not listed in the plan's public interfaces, but required by the AC-1 test of the brief): the brief
  names the completion command `node <root>/.specsmd/aidlc/scripts/bolt-complete.cjs <bolt>` in backticks, the same
  command the profile allows.
- `run/start-install.ts`: `dependenciesInstalled(worktree)` is true only after `installDependencies` saw `npm ci` exit
  0, through a marker written after a successful install. A `node_modules` without the marker, or after a failed
  install, counts as not installed. The marker name and location are free. The tests observe only
  `dependenciesInstalled`, and the recorded `npm` creates no `node_modules`, so `installDependencies` must create any
  directory the marker needs. `runResume` then reinstalls a worktree without the marker.
- `gate/tests/run-step.ts` and `gate/tests/run-tests.ts`: the child processes of `runStep` and `runTestCommand` do not
  inherit `AIDLC_ROLE`, `AIDLC_BACKEND`, `AIDLC_BOLT`, `AIDLC_COORDINATOR_ROOT`, `CLAUDECODE` or `CLAUDE_CODE_*` from the
  gate process. `PATH`, `HOME` and the variables the gate passes itself (`options.env`, the test-run slot marker) still
  reach them. `exec` removes a variable whose value is `undefined`.

Existing tests changed because the new criteria supersede them:

- `src/run/profile.test.ts`: `worker-profile-basics#AC-2` (two tests) and the `worker-profile-basics#AC-1
  worker-profile-basics#AC-2` start test now expect the absolute completion command
  `node <root>/.specsmd/aidlc/scripts/bolt-complete.cjs <bolt>`, and also assert that the relative form is not
  allowed. They fail now and pass once `profile.ts` changes.
- `src/shared/launchers.test.ts` (`aidlc-metrics launcher > is an executable POSIX sh script ...`, `launcher files`)
  and `src/models/cli/launcher.test.ts` check the executable bit (`mode & 0o111`), not `0o755` exactly. This worktree
  was checked out under `umask 002` (launchers are `0o775`), so before the edit these assertions failed here.

Red-gate note: the `launcher-tests-umask` criteria change only tests. The two planned tests use a helper in the test
file and already pass against the current code. There is no production change for them to wait for.

## Tests

- `integrations/specsmd/src/run/profile-completion-path.test.ts` - covers the completion rule:
  - the only completion rule names the absolute script of the root, for a worktree next to the root and one inside it (AC-1)
  - the relative, `./` and worktree-absolute forms of a script planted by the worker are not allowed (AC-2)
  - the allowed command, run from a worktree without `node_modules` and without `NODE_PATH`, loads `fs-extra` and
    `js-yaml` from the root (AC-1, module path)
  - an Orca start writes a brief whose completion command the written profile allows (AC-1)
- `integrations/specsmd/src/run/launch-wait-run.test.ts` - covers the readiness runner:
  - three kinds of wait timeout (Orca exit 1, `satisfied: false`, process runner timeout) end in a refusal naming
    the terminal, without `worker-start` (AC-1)
  - the success order is `prepare`, `wait`, `argv`, with the handle substituted and a wait process timeout above
    `WAIT_TIMEOUT_MS` (AC-1)
  - the skill names a command timeout above the wait timeout (AC-2)
- `integrations/specsmd/src/run/start-install-marker.test.ts` - covers install detection:
  - a partial `node_modules` is not installed (AC-1)
  - a failed `npm ci` leaves the worktree not installed (AC-1)
  - a worktree counts as installed after `npm ci` exits 0 (AC-2)
  - after a start interrupted during `npm ci` (run `starting`, registered worktree, partial `node_modules`),
    `start --resume` runs `npm ci` once (AC-1)
  - a finished install is not repeated on `--resume` (AC-2)
- `integrations/specsmd/src/gate/tests/run-step-clean-env.test.ts` - covers the gate test environment:
  - with worker and client variables in the gate process, the children of `runTestCommand` and `runStep`
    (`testRun`) see none of them, and do see `PATH`, `HOME` and a passed variable (AC-1)
  - the same command gives the same exit status, report and output from a worker and from the coordinator (AC-2)
- `integrations/specsmd/src/shared/launchers.test.ts` - covers the launcher mode check:
  - copies of all seven launchers written under `umask 002` (`0o775`) pass the check and run (AC-1)
  - `0o644` and `0o664` copies fail the check and the system refuses them with `EACCES` (AC-2)

## Stubs

none

## Traceability

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "completion-rule-absolute-path#AC-1":
    tests:
      - "integrations/specsmd/src/run/profile-completion-path.test.ts::completion rule of the worker profile > completion-rule-absolute-path#AC-1 profile completion rule names an absolute path outside the worktree"
      - "integrations/specsmd/src/run/profile-completion-path.test.ts::completion rule of the worker profile > completion-rule-absolute-path#AC-1 the allowed completion command resolves the modules of the root script from a worktree without node_modules"
      - "integrations/specsmd/src/run/profile-completion-path.test.ts::completion rule of the worker profile > completion-rule-absolute-path#AC-1 an orca start writes a brief whose completion command the written profile allows"
  "completion-rule-absolute-path#AC-2":
    tests:
      - "integrations/specsmd/src/run/profile-completion-path.test.ts::completion rule of the worker profile > completion-rule-absolute-path#AC-2 relative script path is not allowed by the profile"
  "readiness-timeout-reported#AC-1":
    tests:
      - "integrations/specsmd/src/run/launch-wait-run.test.ts::Orca launch runner > readiness-timeout-reported#AC-1 timed out wait fails naming the terminal and does not run worker-start"
      - "integrations/specsmd/src/run/launch-wait-run.test.ts::Orca launch runner > readiness-timeout-reported#AC-1 a ready terminal gets worker-start after the wait, both with the handle printed by prepare"
  "readiness-timeout-reported#AC-2":
    tests:
      - "integrations/specsmd/src/run/launch-wait-run.test.ts::Orca launch runner > readiness-timeout-reported#AC-2 skill text names a command timeout above the wait timeout"
  "resume-detects-partial-install#AC-1":
    tests:
      - "integrations/specsmd/src/run/start-install-marker.test.ts::install state of a bolt worktree > resume-detects-partial-install#AC-1 node_modules left by an interrupted install does not count as installed"
      - "integrations/specsmd/src/run/start-install-marker.test.ts::install state of a bolt worktree > resume-detects-partial-install#AC-1 a failed npm ci leaves the worktree not installed"
      - "integrations/specsmd/src/run/start-install-marker.test.ts::aidlc-run start --resume dependency install > resume-detects-partial-install#AC-1 interrupted install is detected and reinstalled on resume"
  "resume-detects-partial-install#AC-2":
    tests:
      - "integrations/specsmd/src/run/start-install-marker.test.ts::install state of a bolt worktree > resume-detects-partial-install#AC-2 a worktree is installed once npm ci finished with exit 0"
      - "integrations/specsmd/src/run/start-install-marker.test.ts::aidlc-run start --resume dependency install > resume-detects-partial-install#AC-2 finished install does not reinstall on resume"
  "green-gate-clean-environment#AC-1":
    tests:
      - "integrations/specsmd/src/gate/tests/run-step-clean-env.test.ts::environment of gate test processes > green-gate-clean-environment#AC-1 test child does not inherit worker variables"
  "green-gate-clean-environment#AC-2":
    tests:
      - "integrations/specsmd/src/gate/tests/run-step-clean-env.test.ts::environment of gate test processes > green-gate-clean-environment#AC-2 results match with and without worker environment"
  "launcher-tests-umask#AC-1": { manual: "test-only change; the tests launchers.test.ts::launcher mode check > launcher-tests-umask#AC-1 and launcher.test.ts stay in the files and run in the green full-suite run under umask 002 (worktree launchers are 0o775)" }
  "launcher-tests-umask#AC-2": { manual: "test-only change; launchers.test.ts::launcher mode check > launcher-tests-umask#AC-2 (0o644 and 0o664 copies fail the check) stays in the file and runs in the green full-suite run" }
properties: []
extensions:
  "f-5a73a638896b":
    epoch: 2
    tests:
      - "integrations/specsmd/src/run/launch-public.test.ts::aidlc-run launch public command > f-5a73a638896b launches the recorded run in readiness order with JSON wait and substituted terminal"
      - "integrations/specsmd/src/run/launch-public.test.ts::aidlc-run launch public command > f-5a73a638896b readiness exit exits 3 naming the terminal without sending the task"
      - "integrations/specsmd/src/run/launch-public.test.ts::aidlc-run launch public command > f-5a73a638896b readiness unsatisfied exits 3 naming the terminal without sending the task"
      - "integrations/specsmd/src/run/launch-public.test.ts::aidlc-run launch public command > f-5a73a638896b readiness timeout exits 3 naming the terminal without sending the task"
      - "integrations/specsmd/src/run/launch-public.test.ts::aidlc-run launch public command > f-5a73a638896b successful text output identifies the launched terminal"
```

## Properties

none

## Manual Criteria

none

## Extensions

`f-5a73a638896b` (epoch 2): public launch command - `integrations/specsmd/src/run/launch-public.test.ts::aidlc-run launch public command > f-5a73a638896b launches the recorded run in readiness order with JSON wait and substituted terminal`, `integrations/specsmd/src/run/launch-public.test.ts::aidlc-run launch public command > f-5a73a638896b readiness exit exits 3 naming the terminal without sending the task`, `integrations/specsmd/src/run/launch-public.test.ts::aidlc-run launch public command > f-5a73a638896b readiness unsatisfied exits 3 naming the terminal without sending the task`, `integrations/specsmd/src/run/launch-public.test.ts::aidlc-run launch public command > f-5a73a638896b readiness timeout exits 3 naming the terminal without sending the task`, `integrations/specsmd/src/run/launch-public.test.ts::aidlc-run launch public command > f-5a73a638896b successful text output identifies the launched terminal`

Five additive tests call `runRunCli` after an Orca run is recorded by `start`. They require the public
`aidlc-run launch <bolt>` command to execute prepare, JSON readiness wait and worker-start in order,
substitute the terminal handle, use a process timeout above the wait timeout, return the terminal in
JSON/text output and refuse three readiness failure outcomes with exit 3 before sending the task.
No production code or existing locked tests changed; no property tests, manual criteria or stubs added.

The JSON wait assertion also covers the mandatory correction associated with unselected
`f-c3112bb97bed`; it does not select that finding or claim a gate disposition for it.

Migration provenance: the developer authorized continuation under the inherited Codex runtime default
on 2026-11-07. The coordinator reported historical resolution `verify.test-author --client codex`
as definition model `opus`, effort `high`, client effort null; this is historical configuration,
not actual runtime usage. The runtime does not expose an exact model identifier or effort to this
role context; neither is fabricated or substituted into historical records.

Focused verification before implementation: `npx vitest run src/run/launch-public.test.ts --reporter=verbose`
reported five assertion failures: public command returned exit 2 (`unknown command "launch"`),
where success expects 0 and readiness failures expect 3. The tests compile without import or syntax errors.


## Procedural Amendment: Launch Boundary Contracts

Conflict `c-db4b40613cff` was resolved as `test-wrong` by the coordinator. This amendment
adds 13 public boundary tests under `readiness-timeout-reported#AC-1`; the original five
epoch-2 repro tests and their finding extension mapping remain unchanged. These are
passing contract tests against the guarded implementation, not new failing repro claims.
The supported pending-amendment lock creates epoch 3 directly from the prior red pass;
no new red gate or review round is required. The executor owns that lock operation.

Each pre-dispatch refusal asserts exit 3, an actionable diagnostic, no injected process
execution and unchanged run state. The worker test uses a directory without bolt/run
files to establish refusal before loading them. Dispatch-output cases assert exit 3,
the affected terminal and inspection guidance, exactly one worker-start, and no invented
handle persisted to the run state. Missing worktree means no recorded worktree; the
unregistered case uses an existing directory outside the registered worktrees.

Amendment traceability (`readiness-timeout-reported#AC-1`):

- `integrations/specsmd/src/run/launch-public.test.ts::aidlc-run launch boundary refusals > worker role is refused before reading a prepared run or executing a process`
- `integrations/specsmd/src/run/launch-public.test.ts::aidlc-run launch boundary refusals > absent run cannot dispatch an Orca task`
- `integrations/specsmd/src/run/launch-public.test.ts::aidlc-run launch boundary refusals > subagent run cannot dispatch an Orca task`
- `integrations/specsmd/src/run/launch-public.test.ts::aidlc-run launch boundary refusals > session run cannot dispatch an Orca task`
- `integrations/specsmd/src/run/launch-public.test.ts::aidlc-run launch boundary refusals > an already dispatched run cannot send a second task`
- `integrations/specsmd/src/run/launch-public.test.ts::aidlc-run launch boundary refusals > missing brief requires preparation before dispatch`
- `integrations/specsmd/src/run/launch-public.test.ts::aidlc-run launch boundary refusals > missing profile requires preparation before dispatch`
- `integrations/specsmd/src/run/launch-public.test.ts::aidlc-run launch boundary refusals > missing worktree cannot receive a task`
- `integrations/specsmd/src/run/launch-public.test.ts::aidlc-run launch boundary refusals > unregistered worktree cannot receive a task`
- `integrations/specsmd/src/run/launch-public.test.ts::aidlc-run launch boundary refusals > missing dispatch id reports the sent task and asks for terminal inspection`
- `integrations/specsmd/src/run/launch-public.test.ts::aidlc-run launch boundary refusals > non-string dispatch id reports the sent task and asks for terminal inspection`
- `integrations/specsmd/src/run/launch-public.test.ts::aidlc-run launch boundary refusals > empty dispatch id reports the sent task and asks for terminal inspection`
- `integrations/specsmd/src/run/launch-public.test.ts::aidlc-run launch boundary refusals > invalid dispatch id reports the sent task and asks for terminal inspection`

Focused amendment verification: `npx vitest run src/run/launch-public.test.ts --reporter=dot`
passed all 18 tests (13 added) in 33.39 seconds. The injected executors perform no real
terminal launch. No property tests, manual criteria or stubs were added. Existing runtime
migration provenance above remains unchanged; exact model/effort remains unavailable.
