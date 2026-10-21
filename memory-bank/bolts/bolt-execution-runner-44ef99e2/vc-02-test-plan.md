---
stage: test
bolt: bolt-execution-runner-44ef99e2
created: 2026-10-20T14:00:00Z
---

# Test Plan - bolt-execution (runner)

## Summary

The test stage is split between two authors. This file holds one traceability block; each part appends its criteria
to it.

## Run module

Ten test files under `integrations/specsmd/src/run/` and `integrations/specsmd/test/`, 92 tests, 4 property tests,
2 manual criteria (`stage-delegation-reconcile#AC-1`, `#EC-3`). Criteria covered here: `bolt-runner-contract#*`,
`backend-selection#*`, `orca-binary-resolution#*`, `stage-delegation-reconcile#*`, `runner-plan#PC-10..PC-12`,
`worker-permission-profile#AC-1..AC-3` and `#EC-2` (refusal by `aidlc-run start`, runner side).

At red all 92 tests fail for an accepted reason: 77 with `NotImplementedError` (the `src/run` stubs) and 15 with an
assertion (repository files not changed yet: catalogue key `construction.worker`, `.gitignore`, skill texts, removed
`delegate` command and test files, bare `orca` program words and duplicate probe/selection/launch code in production
sources, refusal exit codes checked against stub errors).

Fixture (`src/run/test-helpers.ts`): `makeTopicEnv` of the git model (topic `feature/x` checked out in the main work
tree, intent `alpha-1a2b3c4d` with a v2 `git:` block) plus the repository catalogue, `memory-bank/verification.yaml`
and bolt-type definitions, fixture model rules (`claude-code`: haiku/sonnet/opus; `codex`), optional
`memory-bank/execution.yaml`, intent setting `execution.backend`, personal `executor`, and planned bolts of every
type (long tdd, tdd with four stories, short tdd, simple, ddd, spike, `orca_required` bolts, bolts with a missing or an
integrated required bolt, a bolt not planned, a bolt without `owned_paths`, bolts with `..`/absolute owned paths).
`aidlc-run` runs in process (`createRunCli({ exec, platform: "linux", now })`) with an explicit environment without
`ORCA_*`/`AIDLC_*`. The injected process runner answers Orca calls by mode (reachable, missing binary, non-zero exit,
timeout, live dispatch) and runs `aidlc-git bolt start` in process against the fixture (real worktree and branch) or
fails it with a given exit code. `orca-binary-resolution#AC-4` uses fake executables `orca` (writes a marker file) and
`orca-ide` on a test `PATH` with the real process runner.

Contract choices the tests fix (from the plan and its interpretations):

- `--json` prints `result` as `aidlc-git` does: `{"schema":...,"ok":...,"result":{...}}`.
- Brief and profile live in the coordinator root: `memory-bank/bolts/<id>/run/{brief.md,permissions.json}`; the run
  state is `memory-bank/intents/<intent>/run-state.json` with `schema: aidlc-run-state/v1`; tests find the run entry
  as the object with `bolt: <id>` and read its `ended`.
- `launch.prepare` / `launch.argv` exactly as PC-10, binary `orca-ide` for the clean Linux environment; `spawn` with
  `agent_type: aidlc-bolt-worker`, `isolation: null`, `workdir` = bolt worktree (I-5, I-8).
- Probe note forms: `orca unreachable: <binary> not found`, `... timed out after 5000 ms`, `orca unavailable: caller is
  an Orca worker`; the peek is `<binary> orchestration check --terminal <handle> --peek --json` read at
  `result.dispatchId`.
- Run records: stage `construction.worker`, note `backend-rule:<rule>`, valid for `validateRunRecord`.

### Tests

| File | Tests | Covers |
|------|-------|--------|
| `integrations/specsmd/src/run/cli.test.ts` | 4 | `bolt-runner-contract#AC-1` (help, stubs of human-interface and scheduler, start/finish options) |
| `integrations/specsmd/src/run/start.test.ts` | 23 | `bolt-runner-contract#AC-2,3,5,6,8,EC-1,EC-4`; `backend-selection#AC-1..5,7,EC-1,2,4,5`; `runner-plan#PC-10,11,12`; `stage-delegation-reconcile#AC-7,EC-2`; `worker-permission-profile#EC-2` |
| `integrations/specsmd/src/run/finish.test.ts` | 6 | `bolt-runner-contract#AC-7,EC-5,EC-6`; `backend-selection#AC-6`; `stage-delegation-reconcile#EC-1` |
| `integrations/specsmd/src/run/select.test.ts` | 16 (1 property) | `backend-selection#AC-1..4,7,EC-1,EC-4`; `stage-delegation-reconcile#AC-7`; `runner-plan#PC-11` |
| `integrations/specsmd/src/run/orca-binary.test.ts` | 17 (1 property) | `orca-binary-resolution#AC-1..5,EC-1..5`; `backend-selection#EC-3`; `runner-plan#PC-11` |
| `integrations/specsmd/src/run/launch.test.ts` | 8 (2 properties) | `runner-plan#PC-10`; `bolt-runner-contract#EC-2,EC-3`; `stage-delegation-reconcile#AC-3`; `worker-permission-profile#AC-3` |
| `integrations/specsmd/src/run/brief.test.ts` | 3 | `bolt-runner-contract#AC-4` |
| `integrations/specsmd/src/run/profile.test.ts` | 5 | `worker-permission-profile#AC-1..AC-3` |
| `integrations/specsmd/src/run/source-scan.test.ts` | 4 | `orca-binary-resolution#AC-6`; `stage-delegation-reconcile#AC-2,3,6` |
| `integrations/specsmd/src/run/execution-config.test.ts` | 15 | `runner-plan#PC-13` (key set of `memory-bank/execution.yaml` fixed by the coordinator after conflict c-2716e1348870: defaults, every key, exit 5 naming file and key for invalid values and unknown keys) |
| `integrations/specsmd/test/run-wiring.test.ts` | 5 | `bolt-runner-contract#AC-1,AC-8`; `runner-plan#PC-12`; `stage-delegation-reconcile#AC-4,AC-5` |

### Stubs

- `integrations/specsmd/src/run/types.ts` - `Backend`, `BackendSetting`, `RuleId`, `OrcaRequirement`, `Env`,
  `RunExec`, `OrcaProbeResult`, `RunDeps`, `RunRefusedError` (exit 3), `RunConfigError` (exit 5); re-exports the
  sentinel `NotImplementedError` of `src/metrics/types.ts`.
- `orca-binary.ts` - `resolveOrcaBinary(env, platform)`, `probeOrca({ env, platform, cwd, exec })`, `PROBE_TIMEOUT_MS`.
- `execution-config.ts` - `readExecutionConfig`, `readIntentBackend`, `readPersonalExecutor`, `EXECUTION_FILE`.
- `select.ts` - `selectBackend(inputs, probe)` with `SelectionInputs`, `Selection`.
- `brief.ts` (`renderBrief`), `profile.ts` (`buildPermissionProfile`), `launch.ts` (`buildOrcaLaunch`,
  `checkLaunchValue`, `TERMINAL_PLACEHOLDER`), `subagent.ts` (`buildSpawnSpec`, `BOLT_WORKER_AGENT`), `run-state.ts`
  (`runStatePath`, `readRunState`, `updateRunState`, `RUN_STATE_SCHEMA`), `start.ts` (`runStart`), `finish.ts`
  (`runFinish`), `cli.ts` (`createRunCli(deps)`, `runRunCli`), `scheduler/commands.stub.ts`,
  `questions/commands.stub.ts` - bodies throw `NotImplementedError`.
- `integrations/specsmd/src/bin/aidlc-run.ts` (entry point calling `runRunCli`), `integrations/specsmd/bin/aidlc-run`
  (launcher of the `aidlc-models` form), `package.json` bin entry `"aidlc-run": "dist/bin/aidlc-run.js"` - final
  form; the command line reaches the stub path.
- `integrations/specsmd/src/schema/execution.schema.json` - minimal object schema with `$id: aidlc-execution/v1`.

### Amended and removed test files

- Removed (decision D2, `stage-delegation-reconcile#AC-4`): `src/models/delegate/command.test.ts`,
  `delegate-extra.test.ts`, `orca.test.ts`, `executor.test.ts`, `test/models-e2e/delegation.test.ts`. Their probe,
  launch-value and selection cases are covered again by the `src/run/` tests above.
- Moved: the three `nativeModelPattern` cases of `executor.test.ts` to `src/models/delegate/native-model.test.ts`
  (assertions unchanged; they pass now; not in the traceability block).
- `test/model-selection-wiring.test.ts`: `delegate` removed from `DESIGNED_COMMANDS`; "step 7 asks for the executor,
  runs it and records the run" replaced by "step 7 names the runner of the one execution model and no stage
  delegation" (no `aidlc-models delegate` in step 7, the skill names `aidlc-run start`); in "the bolt type describes
  the role models section" the expectation `executor: orca` is replaced by `not.toContain("aidlc-models delegate")`.
  These three tests fail until the skill texts change (not in the traceability block).
- `src/git/worktree/orca-client.test.ts`: the expected program word of the five argv assertions is
  `resolveOrcaBinary(process.env, process.platform)` instead of the literal `orca` (fails with the sentinel until the
  resolver exists).
- `src/models/runs/test-helpers.ts` (`installOrca`): the stub environment also sets `ORCA_CLI_COMMAND` to the stub
  path, so the `aidlc-models record --orca-dispatch` tests keep reaching the stub once `src/models/runs/orca.ts` takes
  the binary from the resolver.

### Properties

- `orca-binary-resolution#AC-1..AC-3`: the resolver returns the trimmed `ORCA_CLI_COMMAND`, else `orca-dev`, else on
  Linux `orca` exactly with `ORCA_TERMINAL_HANDLE` and `orca-ide` otherwise, else `orca`; never bare `orca` on Linux
  without the marker - `orca-binary.test.ts`; generator: optional empty, blank or path values of the three variables x
  platform.
- `backend-selection#AC-1/#AC-2`, `runner-plan#PC-11`: `selectBackend` equals an oracle of the table rows 1-5, 10-14
  and section 2 (refusal = exit 3), never `session` outside the setting rows, never `orca` for a worker caller, probe
  at most once - `select.test.ts`; generator: flag, intent, personal and project settings, client, bolt
  type/complexity/stories, `orca_required`, coordinator mode, `accept_coordinator_prompts`, probe result (300 runs).
- `bolt-runner-contract#EC-2`: any brief path is exactly one element of `launch.argv` - `launch.test.ts`; generator:
  arbitrary strings under `/b/`.
- `bolt-runner-contract#EC-3`: any model id with a leading dash or a shell metacharacter exits 5 - `launch.test.ts`;
  generator: dash-prefixed strings and strings holding one metacharacter.

### Manual criteria

- `stage-delegation-reconcile#AC-1`: the decision record is a document; checked by a human at CP-A and CP-C.
- `stage-delegation-reconcile#EC-3`: covered by the decision record (roles as subagents of the bolt executor, an own
  Orca process only as a bolt through `aidlc-run start --backend orca`); checked at CP-C.

### Ambiguities resolved by the tests

- `bolt-runner-contract#EC-4` "exit code of the git step is reported": a non-zero exit and the git exit code (4) in
  stderr; `aidlc-run` need not exit with that code.
- Row `short-bolt` with `subagent` unavailable and Orca reachable: the backend `orca` is checked, the rule id is not
  (the table does not name it).
- `backend-selection#AC-5` "no fallback to the project setting": exit 5 and no result of the project backend.
- `worker-permission-profile#AC-2`: rules are checked by content (each write rule contains the worktree path; Bash
  rules contain the command text), not by an exact rule syntax; `deny` holds the human-only gate commands in bare and
  `integrations/specsmd/bin/aidlc-gate` form and guarded writes of `verification`, `.claude`, `run-state.json` (I-4).
- `stage-delegation-reconcile#AC-5`: the skill names `aidlc-run start` and `aidlc-run finish`; the Role Models section
  of the tdd bolt type names `subagent` and `aidlc-run start`.
- PC-11 peek output: `dispatchId` is read from `result.dispatchId` of `orchestration check --peek --json`.

## Extension 2 (run module)

Conflict c-6124f92ca239 resolved test-wrong; binding changes of the coordinator. Changed files and items:

- `integrations/specsmd/src/run/brief.test.ts` (D2): the subagent prefix is
  `export AIDLC_ROLE=worker AIDLC_BACKEND=subagent; cd <worktree> && `.
- `integrations/specsmd/src/run/launch.test.ts` (D2): the worker command carries `AIDLC_BACKEND=orca` right after
  `AIDLC_ROLE=worker` (exact string, `sh` word list, and one added assertion on the word order).
- `integrations/specsmd/src/run/start.test.ts` (D2, W): PC-10 worker command with `AIDLC_BACKEND=orca`; every whole-bolt
  worker resolves to `sonnet` / `medium` (AC-2, AC-3, AC-6, AC-8 expectations; test names unchanged).
- `integrations/specsmd/src/run/profile.test.ts` (D2): the Orca worker command contains
  `AIDLC_ROLE=worker AIDLC_BACKEND=orca`.
- `integrations/specsmd/src/run/finish.test.ts` (W, F3): the orca record has model `sonnet`; EC-1 reads the runner
  record (no usage) from `usage_unknown` and the stage-path line from `by_stage`.
- `integrations/specsmd/src/run/execution-config.test.ts` (D3): defaults and the full-key read include
  `subagent_resume` (default true); new tests "subagent_resume defaults to true when the key is absent" and "a
  non-boolean subagent_resume exits 5 naming the file and the key"; the full-key read reports a load error as an
  assertion.
- `integrations/specsmd/test/run-wiring.test.ts` (W): catalogue entry `construction.worker: { tier: standard, effort:
  medium }`.
- `integrations/specsmd/src/models/catalog/test-helpers.ts` (F2): `ALL_KEYS` lists `construction.worker` (30 keys).

D5 (`inbox` refused for workers) and the D2 marker guard on `AIDLC_BACKEND` belong to the hook, gate and policy part.

## Round 2 additions - run module

New file `integrations/specsmd/src/run/findings-r2.test.ts` (3 tests, all fail now on an assertion). Linked in the
`criteria` map only, not in `extensions` (coordinator instruction: `f-a8792930b644` is advisory and cannot be selected;
`f-f2f5b5b7d843` is linked to `bolt-runner-contract#AC-7` only).

- `f-a8792930b644` with the accepted decision `f-57c74242810c` (`worker-permission-profile#AC-2`, `#AC-7`):
  - `integrations/specsmd/src/run/findings-r2.test.ts::round 2: read-only search commands of the worker profile > f-a8792930b644 an Orca worker may run the read-only search commands and is denied their writing forms` - the profile has allow rules for grep, rg, `sed -n`, find and `git grep`; an Orca worker may run grep, rg,
    ls, cat, head, tail, wc, `sed -n`, find and `git grep` without an escalation line; `find -delete`, `find -exec`,
    `find -execdir` and `sed -i` are denied. Fails now: no grep rule in the profile.
  - `integrations/specsmd/src/run/findings-r2.test.ts::round 2: read-only search commands of the worker profile > f-a8792930b644 a verifier role bound to a running subagent bolt may search its worktree without an escalation` - an `aidlc-functional-verifier` subagent bound by its `cd` to a running subagent bolt may run rg, grep,
    `git grep` and `sed -n` in the worktree with no escalation line. Fails now: rg is outside the profile.
- `f-f2f5b5b7d843` (also `f-17db53f730a2`; `bolt-runner-contract#AC-7`): `integrations/specsmd/src/run/findings-r2.test.ts::round 2: aidlc-run finish by a subagent worker > f-f2f5b5b7d843 a subagent worker in its worktree may finish its own run and still not another one` - with the subagent prefix environment
  (`AIDLC_ROLE=worker AIDLC_BACKEND=subagent`, no `AIDLC_BOLT`) and the bolt worktree as working directory, finish of
  another running bolt exits 3 and leaves its run open, finish of the own bolt exits 0, writes one run record and ends
  the run. Fails now: the own finish exits 3 (`AIDLC_BOLT=` empty).

## Hook, gate and policy

Criteria: `worker-permission-profile#AC-4..AC-7`, `#EC-1`, `#EC-3..EC-5`, `runner-plan#PC-1..PC-9`. 72 tests (1
property), all failing now for an accepted reason: the hook tests stop in the fixture on `NotImplementedError:
buildPermissionProfile` (the profile is produced by the generator of `src/run/profile.ts`, so the hook is tested
against the generated rule form, not a hand-written one); the gate, `aidlc-run` and `decide-allowed` tests fail on
assertions (the current code allows, classifies as `none` or reads the worker-writable level); `resolveTrustedLevel`
raises `NotImplementedError`.

### Tests

| File | Tests | Criteria |
|------|-------|----------|
| `integrations/specsmd/src/hook/worker-profile.test.ts` | 14 | `worker-permission-profile#AC-4..AC-7`, `#EC-1`, `#EC-3`, `#EC-4`, `#EC-5`; `runner-plan#PC-9` |
| `integrations/specsmd/src/hook/worker-marker.test.ts` | 14 | `runner-plan#PC-3`, `#PC-4` |
| `integrations/specsmd/src/gate/loop/worker-role.test.ts` | 22 (1 property) | `runner-plan#PC-1` (built `dist/bin/aidlc-gate.js`, every human-decision command, eight start forms), `#PC-2` (built `dist/bin/aidlc-run.js`), `#PC-4` (gate after the subagent prefix) |
| `integrations/specsmd/src/autonomy/trusted-root.test.ts` | 8 | `runner-plan#PC-5` (decide-allowed and the gate in a bolt worktree; topic worktree and topic branch sources; three fail-closed causes) |
| `integrations/specsmd/src/autonomy/decide-allowed-runner.test.ts` | 13 | `runner-plan#PC-6`, `#PC-7`, `#PC-8` |

Fixture: `makeWorkerFixture` (in `src/hook/test-helpers.ts`) builds a coordinator repository with intent, unit and bolt,
a bolt worktree on `bolt/<bolt>` (`git worktree add`), `run/permissions.json` from `buildPermissionProfile` in the
coordinator root, and a `running` entry in `run-state.json` (type `RunState` of `src/run/run-state.ts`). Orca workers
are marked by `AIDLC_ROLE=worker`, `AIDLC_BOLT`, `AIDLC_COORDINATOR_ROOT` in `HookEnv.vars`; subagent workers by
`agent_id` and `agent_type: aidlc-bolt-worker` with an empty environment. Spawned processes get an explicit environment
(`PATH` of system directories, a temporary `HOME`, `AIDLC_ROLE`); no `ORCA_*` or `AIDLC_*` is inherited. The shell-form
tests put an `aidlc-gate` launcher that records its exit code and an `ssh`-like wrapper (`shift; exec sh -c "$*"`) on a
temporary `PATH`; they need `sh`, `bash` and `zsh`.

### Stubs

- `integrations/specsmd/src/hook/worker-profile.ts`: `WORKER_MARKERS`, `BOLT_WORKER_AGENT_TYPE`, `WorkerContext`,
  `WorkerCheckEnv`, `subagentCommandPrefix`, `findWorkerContext`, `checkWorkerProfile` (bodies raise
  `NotImplementedError`); not wired into `pre-tool-use.ts` (not a stub file).
- `integrations/specsmd/src/gate/loop/worker-role.ts`: `isWorkerRole`, `workerRefusal`.
- `integrations/specsmd/src/autonomy/trusted-root.ts`: `TrustedLevel`, `resolveTrustedLevel`.
- The tests import only `resolveTrustedLevel`; the other exports are a suggested shape the implementation may change.

### Amended test files

- `integrations/specsmd/src/hook/test-helpers.ts`: additive only - new imports and the exports `WORKER_INTENT`,
  `WORKER_UNIT`, `WORKER_BOLT`, `WorkerFixture`, `WorkerFixtureOptions`, `makeWorkerFixture`; existing helpers
  unchanged.

### Properties

- `runner-plan#PC-1`: for any human-decision command of the gate and any non-empty `AIDLC_ROLE` other than
  `coordinator`, the gate exits 3 and the files under `memory-bank/bolts` and `memory-bank/intents` stay byte-identical
  - `worker-role.test.ts`; generator: the nine command forms x `fc.string` of 1-12 characters (30 runs), run in process
  through `runCli` with the environment of the CLI context (the spawned forms cover the process environment).

### Ambiguities resolved by the tests

- `worker-permission-profile#AC-4` reason: must contain the action text, the profile path
  `memory-bank/bolts/<bolt>/run/permissions.json`, the word `coordinator` and a form of `escalate`.
- `worker-permission-profile#AC-4`, subagent write: a `Write` of a subagent bolt worker (no command prefix) is matched
  against the profile of the single running subagent run of `run-state.json`.
- `worker-permission-profile#AC-5` / `runner-plan#PC-9`: `action` contains the tool name and the command text or the
  file path; `stage` is a string or `null`; `ts` is `YYYY-MM-DDTHH:MM:SSZ`; the key set is exactly
  `v, kind, bolt, stage, action, reason, ts` with `v` first (other key order not checked). The line goes to the
  coordinator root, none to the bolt worktree; the lock directory `events.jsonl.lock` is released.
- `worker-permission-profile#AC-6`: `HookDecision` has no `ask` kind; the test checks that every answer across the rule
  modules (path, git, bash decision guard, profile, agent) is `allow`, `deny` or `update`, and that the out-of-profile
  and forbidden calls are `deny`.
- `worker-permission-profile#AC-7`: the stage commands are the literal command lines of a worker (verification argv
  with the placeholder filled, `git add|commit|status|diff|log`, `aidlc-git`, `aidlc-models`, `aidlc-run ask|finish`,
  and for the tdd type `aidlc-gate status|red|lock|green`) plus `Write` and `Edit` of the bolt directory, the unit
  directory and the owned path; no gate state is present in the worktree.
- `worker-permission-profile#EC-3`: the lock is held through the lock file of `withLock` (`events.jsonl.lock/.lock`
  with a live pid); the hook runs with `lockTimeoutMs: 400`; the escalation text goes to stderr and no line is written.
- `worker-permission-profile#EC-5`: checked as a security verifier inside an Orca worker in phase `verifying`: a
  production write is denied by the role rule and `git push` is denied by the profile with an escalation line. Not
  checked: a verifier's own report under `verification/`, which I-4 puts in the profile `deny` list while the role rules
  allow it; the implementation must decide that order (see report).
- `runner-plan#PC-1` "exit 3 before reading state": checked by exit code, a stderr naming the command head and
  `worker`, and byte-identical state; the commands are given valid options so that option parsing (exit 2) does not
  hide the refusal. Not refused: `status` under the worker role (exit 0).
- `runner-plan#PC-1` zsh glob form: `<bin>/aidlc-g[a]te` run by `zsh -c`.
- `runner-plan#PC-2`: tested in `worker-role.test.ts` through the built `dist/bin/aidlc-run.js` (exit 3 and a stderr
  naming `autonomy set` or `answer` and `worker`; `autonomy get` and `decide-allowed` exit 0 under the worker role).
  `answer` is called without arguments: the refusal comes before argument handling.
- `runner-plan#PC-3` reason: names the variable (`AIDLC_ROLE`, `AIDLC_BOLT` or `AIDLC_COORDINATOR_ROOT`); `env -i` and
  `env --ignore-environment` name `AIDLC_ROLE`. The coordinator session may run `unset AIDLC_ROLE`.
- `runner-plan#PC-4` prefix: the exact text `export AIDLC_ROLE=worker; cd <worktree> && ` with the unquoted absolute
  worktree path of `run-state.json`; a prefix naming a directory that is not a running worktree, or setting another
  role value, is denied with the required prefix in the reason.
- `runner-plan#PC-5`: fail-closed output must name the source: `state.json` (no gate state), the missing base commit
  id, or the unreadable topic branch name, in stdout or stderr of `decide-allowed` (exit 0, decision `human`); the
  gate refusal is checked as a non-zero exit with the state file unchanged.
- `runner-plan#PC-6`: the `--bolt` of the command is checked through the existing mismatch error (exit 2 naming both
  values); a fail-closed line exits 2 with a stderr that is not the `is not a human-decision command` message.
- `runner-plan#PC-7`: at `assisted` and `supervised`, `--kind procedural` on `resume --extra-round` exits 3 with empty
  stdout; budget raises are `human`; at `autonomous` `resume --extra-round` stays `coordinator`.
- `runner-plan#PC-8`: rule `always-human.bolt-state-unreadable`; checked for invalid JSON and an unknown schema under
  the root, a broken state in the `git worktree list` worktree of `bolt/<id>` (a repaired state gives `coordinator`),
  and a broken state in the worktree recorded in `run-state.json`; the file name `state.json` appears in the output.

## Extension 2 - hook, gate and policy

Conflict `c-6124f92ca239` resolved `test-wrong`; items D2, D5, F1. No test removed, no assertion removed, names kept.

- `integrations/specsmd/src/hook/worker-marker.test.ts` (D2): the subagent prefix is
  `export AIDLC_ROLE=worker AIDLC_BACKEND=subagent; cd <worktree> && ` in every PC-3/PC-4 test; the PC-4 test with
  another role value keeps `AIDLC_BACKEND=subagent`. New: PC-3 export, prefix assignment, `unset` and `env -u` of
  `AIDLC_BACKEND` by an Orca worker; PC-3 `unset` and `export` of `AIDLC_BACKEND` after the subagent prefix; PC-4 a
  prefix with `AIDLC_BACKEND=orca` is denied with the required prefix in the reason.
- `integrations/specsmd/src/hook/test-helpers.ts` (D2): `makeWorkerFixture` Orca environment adds
  `AIDLC_BACKEND=orca` (the worker command of D2).
- `integrations/specsmd/src/gate/loop/worker-role.test.ts` (D2, D5): the PC-1/PC-4 subagent-prefix start form uses the
  D2 prefix; new PC-2 test: `aidlc-run inbox --intent <id>` exits 3 under the worker role (empty stdout, stderr naming
  `inbox` and the worker, state unchanged) and is not refused (exit other than 3) for the coordinator environment.
- `integrations/specsmd/src/hook/worker-profile.test.ts` (F1): the AC-7 fake worker commits with
  `git commit -m "feat(x): change x"`.

## Traceability

The gates read exactly one fenced block with the info string `yaml aidlc-traceability` from this file.

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "bolt-runner-contract#AC-1":
    tests:
      - "integrations/specsmd/test/run-wiring.test.ts::aidlc-run wiring > bolt-runner-contract#AC-1 the launcher, the entry point and the bin entry exist and the command line lists start and finish"
      - "integrations/specsmd/src/run/cli.test.ts::aidlc-run command tree > bolt-runner-contract#AC-1 the help lists start, finish, ask, inbox, answer, autonomy and decide-allowed"
      - "integrations/specsmd/src/run/cli.test.ts::aidlc-run command tree > bolt-runner-contract#AC-1 ask, inbox and answer exit 1 with not implemented (unit human-interface)"
      - "integrations/specsmd/src/run/cli.test.ts::aidlc-run command tree > bolt-runner-contract#AC-1 the scheduler commands exit 1 with not implemented (unit bolt-execution)"
      - "integrations/specsmd/src/run/cli.test.ts::aidlc-run command tree > bolt-runner-contract#AC-1 start and finish print their own help with the documented options"
  "bolt-runner-contract#AC-2":
    tests:
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start contract > bolt-runner-contract#AC-2 an orca start exits 0 with the result fields and the worker-start argv of the resolved binary"
  "bolt-runner-contract#AC-3":
    tests:
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start contract > bolt-runner-contract#AC-3 a subagent start prints the spawn spec of the decision table and starts no process"
      - "integrations/specsmd/src/run/findings-r1.test.ts::start findings of round 1 > f-8fea661a413d a model id that is not a native alias makes subagent unavailable"
  "bolt-runner-contract#AC-4":
    tests:
      - "integrations/specsmd/src/run/brief.test.ts::brief of a started run > bolt-runner-contract#AC-4 the brief of every bolt type names the bolt, worktree, type, stories and the stages in order"
      - "integrations/specsmd/src/run/brief.test.ts::brief of a started run > bolt-runner-contract#AC-4 the brief sends every question and out-of-profile action to the coordinator, never to a local prompt"
      - "integrations/specsmd/src/run/brief.test.ts::brief of a started run > bolt-runner-contract#AC-4 an Orca brief names the AIDLC_ROLE=worker marker and a subagent brief names agent_id and the cd prefix"
  "bolt-runner-contract#AC-5":
    tests:
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start contract > bolt-runner-contract#AC-5 an unknown bolt, a bolt not planned and a bolt with a missing required bolt exit 3 and create nothing"
  "bolt-runner-contract#AC-6":
    tests:
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start contract > bolt-runner-contract#AC-6 a dry run prints the same result with dry_run true and creates nothing"
  "bolt-runner-contract#AC-7":
    tests:
      - "integrations/specsmd/src/run/finish.test.ts::aidlc-run finish > bolt-runner-contract#AC-7 appends exactly one run record with the backend, the outcome and the rule, ends the run, and refuses a second finish"
      - "integrations/specsmd/src/run/finish.test.ts::aidlc-run finish > bolt-runner-contract#AC-7 a failed orca run is recorded with executor orca and outcome failed"
      - "integrations/specsmd/src/run/findings-r2.test.ts::round 2: aidlc-run finish by a subagent worker > f-f2f5b5b7d843 a subagent worker in its worktree may finish its own run and still not another one"
  "bolt-runner-contract#AC-8":
    tests:
      - "integrations/specsmd/test/run-wiring.test.ts::aidlc-run wiring > bolt-runner-contract#AC-8 the catalogue has the stage key construction.worker"
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start contract > bolt-runner-contract#AC-8 the model and effort of a whole-bolt worker resolve from construction.worker"
  "bolt-runner-contract#EC-1":
    tests:
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start contract > bolt-runner-contract#EC-1 a bolt that is already running exits 3 and creates nothing more"
  "bolt-runner-contract#EC-2":
    tests:
      - "integrations/specsmd/src/run/launch.test.ts::buildOrcaLaunch > bolt-runner-contract#EC-2 a brief and paths with spaces are single elements and quoted words of the command"
      - "integrations/specsmd/src/run/launch.test.ts::buildOrcaLaunch > bolt-runner-contract#EC-2 property: any brief path is exactly one element of argv"
  "bolt-runner-contract#EC-3":
    tests:
      - "integrations/specsmd/src/run/launch.test.ts::buildOrcaLaunch > bolt-runner-contract#EC-3 a model id starting with a dash or holding shell metacharacters exits 5"
      - "integrations/specsmd/src/run/launch.test.ts::buildOrcaLaunch > bolt-runner-contract#EC-3 property: any model id with a leading dash or a shell metacharacter exits 5"
  "bolt-runner-contract#EC-4":
    tests:
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start contract > bolt-runner-contract#EC-4 a failed aidlc-git bolt start rolls back the brief, the profile and the run state and reports its exit code"
      - "integrations/specsmd/src/run/findings-r1.test.ts::start findings of round 1 > f-150c131b5d80 a failure after the git step leaves no worktree and branch behind unless the error names them"
  "bolt-runner-contract#EC-5":
    tests:
      - "integrations/specsmd/src/run/finish.test.ts::aidlc-run finish > bolt-runner-contract#EC-5 finish of a bolt that was never started exits 3 and writes no run record"
  "bolt-runner-contract#EC-6":
    tests:
      - "integrations/specsmd/src/run/finish.test.ts::aidlc-run finish > bolt-runner-contract#EC-6 an unknown outcome exits 2 and changes nothing"
  "backend-selection#AC-1":
    tests:
      - "integrations/specsmd/src/run/select.test.ts::selectBackend rows > backend-selection#AC-1 the first match wins in the order flag, intent setting, personal override, project setting, table, fallback"
      - "integrations/specsmd/src/run/select.test.ts::selectBackend rows > backend-selection#AC-1 the orca_required rows select orca and refuse without Orca"
      - "integrations/specsmd/src/run/select.test.ts::selectBackend rows > backend-selection#AC-1 long-bolt needs a tdd bolt with avg_complexity >= 2 or at least four stories"
      - "integrations/specsmd/src/run/select.test.ts::selectBackend rows > backend-selection#AC-1 a short bolt with subagent unavailable in acceptEdits mode refuses without Orca and names backend session"
      - "integrations/specsmd/src/run/select.test.ts::selectBackend property > backend-selection#AC-1 property: the first matching row with its rule, never session from the table, never orca for an Orca worker"
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start backend selection > backend-selection#AC-1 without a flag the intent setting, the project setting and the table rules decide, with the rule in the result"
  "backend-selection#AC-2":
    tests:
      - "integrations/specsmd/src/run/select.test.ts::selectBackend rows > backend-selection#AC-2 a flag selects its backend with rule flag; session needs no probe"
      - "integrations/specsmd/src/run/select.test.ts::selectBackend rows > backend-selection#AC-2 session comes only from the flag or an explicit setting, never from the table or the fallback"
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start backend selection > backend-selection#AC-2 the flag wins over every setting with rule flag"
  "backend-selection#AC-3":
    tests:
      - "integrations/specsmd/src/run/select.test.ts::selectBackend rows > backend-selection#AC-3 a forced orca with a failed probe exits 3 with the probe notes"
      - "integrations/specsmd/src/run/select.test.ts::selectBackend rows > backend-selection#AC-3 without a forced backend a failed probe falls back to subagent with the probe notes"
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start backend selection > backend-selection#AC-3 a forced orca with Orca unreachable exits 3 with the probe notes and creates nothing"
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start backend selection > backend-selection#AC-3 without a forced backend an unreachable Orca falls back to subagent with the notes in the result"
  "backend-selection#AC-4":
    tests:
      - "integrations/specsmd/src/run/select.test.ts::selectBackend rows > backend-selection#AC-4 a forced subagent for a client that is not claude-code exits 3 naming the client"
      - "integrations/specsmd/src/run/select.test.ts::selectBackend rows > backend-selection#AC-4 the rule non-claude-client selects orca for a client that is not claude-code"
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start backend selection > backend-selection#AC-4 a forced subagent for a codex assignment exits 3 naming the client; auto selects orca by non-claude-client"
      - "integrations/specsmd/src/run/findings-r1.test.ts::start findings of round 1 > f-ed8fdc8a2100 a non-Claude client gets the single-step worker-start with its orca agent and no claude command"
  "backend-selection#AC-5":
    tests:
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start backend selection > backend-selection#AC-5 an intent setting outside auto|orca|subagent|session exits 5 naming the file and the key without falling back"
  "backend-selection#AC-6":
    tests:
      - "integrations/specsmd/src/run/finish.test.ts::aidlc-run finish > backend-selection#AC-6 the run record carries the selected backend in executor and the table rule in the note"
  "backend-selection#AC-7":
    tests:
      - "integrations/specsmd/src/run/select.test.ts::selectBackend rows > backend-selection#AC-7 the probe runs at most once per selection"
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start backend selection > backend-selection#AC-7 the same plan of bolts with backend auto, Orca reachable and unreachable, probes at most once per start"
  "backend-selection#EC-1":
    tests:
      - "integrations/specsmd/src/run/select.test.ts::selectBackend rows > backend-selection#EC-1 intent auto with project orca applies the table rules"
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start backend selection > backend-selection#EC-1 intent auto wins over project orca: the decision-table rule applies"
  "backend-selection#EC-2":
    tests:
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start backend selection > backend-selection#EC-2 a missing execution.yaml is backend auto"
  "backend-selection#EC-3":
    tests:
      - "integrations/specsmd/src/run/orca-binary.test.ts::probeOrca > backend-selection#EC-3 a probe that times out after 5 s is failed with the reason in the notes"
  "backend-selection#EC-4":
    tests:
      - "integrations/specsmd/src/run/select.test.ts::selectBackend rows > backend-selection#EC-4 a non-Claude client with Orca unreachable exits 3 naming the rule non-claude-client"
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start backend selection > backend-selection#EC-4 a non-Claude client with Orca unreachable exits 3 with rule non-claude-client"
  "backend-selection#EC-5":
    tests:
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start backend selection > backend-selection#EC-5 a dry run with Orca reachable runs the probe and creates nothing"
  "orca-binary-resolution#AC-1":
    tests:
      - "integrations/specsmd/src/run/orca-binary.test.ts::resolveOrcaBinary > orca-binary-resolution#AC-1 returns ORCA_CLI_COMMAND whatever the other variables and the platform are"
      - "integrations/specsmd/src/run/orca-binary.test.ts::resolveOrcaBinary > orca-binary-resolution#AC-1..AC-3 property: the resolver follows the rule and never returns bare orca on Linux without the marker"
  "orca-binary-resolution#AC-2":
    tests:
      - "integrations/specsmd/src/run/orca-binary.test.ts::resolveOrcaBinary > orca-binary-resolution#AC-2 returns orca-dev when ORCA_CLI_COMMAND is unset and ORCA_DEV_REPO_ROOT is set"
      - "integrations/specsmd/src/run/orca-binary.test.ts::resolveOrcaBinary > orca-binary-resolution#AC-1..AC-3 property: the resolver follows the rule and never returns bare orca on Linux without the marker"
  "orca-binary-resolution#AC-3":
    tests:
      - "integrations/specsmd/src/run/orca-binary.test.ts::resolveOrcaBinary > orca-binary-resolution#AC-3 returns orca-ide on Linux without the terminal marker, orca with it, orca elsewhere"
      - "integrations/specsmd/src/run/orca-binary.test.ts::resolveOrcaBinary > orca-binary-resolution#AC-1..AC-3 property: the resolver follows the rule and never returns bare orca on Linux without the marker"
  "orca-binary-resolution#AC-4":
    tests:
      - "integrations/specsmd/src/run/orca-binary.test.ts::Orca binary on a test PATH > orca-binary-resolution#AC-4 neither the probe nor a dry-run start runs a bare orca outside an Orca terminal"
  "orca-binary-resolution#AC-5":
    tests:
      - "integrations/specsmd/src/run/orca-binary.test.ts::probeOrca > orca-binary-resolution#AC-5 a missing binary is unreachable with the binary in the note and no other binary is tried"
  "orca-binary-resolution#AC-6":
    tests:
      - "integrations/specsmd/src/run/source-scan.test.ts::production sources > orca-binary-resolution#AC-6 no production file uses the literal orca as the program of an exec call or a launch array"
  "orca-binary-resolution#EC-1":
    tests:
      - "integrations/specsmd/src/run/orca-binary.test.ts::resolveOrcaBinary > orca-binary-resolution#EC-1 treats an empty ORCA_CLI_COMMAND as unset"
  "orca-binary-resolution#EC-2":
    tests:
      - "integrations/specsmd/src/run/orca-binary.test.ts::resolveOrcaBinary > orca-binary-resolution#EC-2 trims surrounding whitespace of ORCA_CLI_COMMAND"
  "orca-binary-resolution#EC-3":
    tests:
      - "integrations/specsmd/src/run/orca-binary.test.ts::probeOrca > orca-binary-resolution#EC-3 a binary that exits non-zero is unreachable with the exit status and nothing else is tried"
  "orca-binary-resolution#EC-4":
    tests:
      - "integrations/specsmd/src/run/orca-binary.test.ts::resolveOrcaBinary > orca-binary-resolution#EC-4 uses orca inside an Orca terminal on Linux"
      - "integrations/specsmd/src/run/orca-binary.test.ts::probeOrca > orca-binary-resolution#EC-4 probes orca inside an Orca terminal and is reachable without a live dispatch"
  "orca-binary-resolution#EC-5":
    tests:
      - "integrations/specsmd/src/run/orca-binary.test.ts::resolveOrcaBinary > orca-binary-resolution#EC-5 uses the ORCA_CLI_COMMAND exported for a WSL session as one executable"
      - "integrations/specsmd/src/run/orca-binary.test.ts::probeOrca > orca-binary-resolution#EC-5 probes exactly the ORCA_CLI_COMMAND value"
  "stage-delegation-reconcile#AC-1": { manual: "the decision record memory-bank/bolts/bolt-execution-runner-44ef99e2/delegation-decision.md is a document; its content (single model, delegate removed) is reviewed by a human at CP-A and CP-C" }
  "stage-delegation-reconcile#AC-2":
    tests:
      - "integrations/specsmd/src/run/source-scan.test.ts::production sources > stage-delegation-reconcile#AC-2 one probe, one backend selection and one launch builder exist and aidlc-run start uses them"
  "stage-delegation-reconcile#AC-3":
    tests:
      - "integrations/specsmd/src/run/launch.test.ts::buildOrcaLaunch > stage-delegation-reconcile#AC-3 no launch array names --worktree current; both name the bolt worktree as path:<absolute>"
      - "integrations/specsmd/src/run/source-scan.test.ts::production sources > stage-delegation-reconcile#AC-3 no production file builds a launch with --worktree current"
  "stage-delegation-reconcile#AC-4":
    tests:
      - "integrations/specsmd/test/run-wiring.test.ts::aidlc-run wiring > stage-delegation-reconcile#AC-4 aidlc-models no longer lists delegate and its tests are removed from the delegate module"
  "stage-delegation-reconcile#AC-5":
    tests:
      - "integrations/specsmd/test/run-wiring.test.ts::aidlc-run wiring > stage-delegation-reconcile#AC-5 the skill and the bolt type describe aidlc-run start and finish and no removed command"
      - "integrations/specsmd/src/run/findings-r1.test.ts::text findings of round 1 > f-8721246c9b35 bolt-start leaves the start of a planned bolt to aidlc-run start before any aidlc-git bolt start"
  "stage-delegation-reconcile#AC-6":
    tests:
      - "integrations/specsmd/src/run/source-scan.test.ts::production sources > stage-delegation-reconcile#AC-6 the delegate module keeps only nativeModelPattern and the hook still forces the role model and effort"
  "stage-delegation-reconcile#AC-7":
    tests:
      - "integrations/specsmd/src/run/select.test.ts::selectBackend rows > stage-delegation-reconcile#AC-7 the personal executor overrides between the intent setting and the project setting with rule personal-override"
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start backend selection > stage-delegation-reconcile#AC-7 the personal executor selects the backend with rule personal-override"
  "stage-delegation-reconcile#EC-1":
    tests:
      - "integrations/specsmd/src/run/finish.test.ts::aidlc-run finish > stage-delegation-reconcile#EC-1 run records written by the stage path stay readable by aidlc-models report next to a runner record"
  "stage-delegation-reconcile#EC-2":
    tests:
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start backend selection > stage-delegation-reconcile#EC-2 a personal executor orca is honoured and never silently ignored"
  "stage-delegation-reconcile#EC-3": { manual: "covered by the decision record (verification roles through Orca replaced by subagents of the bolt executor or a bolt started with aidlc-run start --backend orca); reviewed by a human at CP-C" }
  "runner-plan#PC-10":
    tests:
      - "integrations/specsmd/src/run/launch.test.ts::buildOrcaLaunch > runner-plan#PC-10 prepare creates the terminal with the worker command and argv takes it over with the brief"
      - "integrations/specsmd/src/run/launch.test.ts::buildOrcaLaunch > runner-plan#PC-10 omits --effort when the effort is null"
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start contract > runner-plan#PC-10 an orca start prints the prepare array of the terminal and the takeover argv with the terminal placeholder"
  "runner-plan#PC-11":
    tests:
      - "integrations/specsmd/src/run/orca-binary.test.ts::probeOrca > runner-plan#PC-11 a caller with a worker AIDLC_ROLE makes orca unavailable with the worker note"
      - "integrations/specsmd/src/run/orca-binary.test.ts::probeOrca > runner-plan#PC-11 a live dispatch of the terminal makes orca unavailable and the peek belongs to the probe"
      - "integrations/specsmd/src/run/orca-binary.test.ts::probeOrca > runner-plan#PC-11 the coordinator role and a terminal without a dispatch keep orca available"
      - "integrations/specsmd/src/run/select.test.ts::selectBackend rows > runner-plan#PC-11 for an Orca worker caller rows that require orca refuse and long-bolt falls back to subagent"
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start backend selection > runner-plan#PC-11 a start by an Orca worker refuses forced orca and runs a long bolt on subagent"
  "runner-plan#PC-12":
    tests:
      - "integrations/specsmd/test/run-wiring.test.ts::aidlc-run wiring > runner-plan#PC-12 the repository ignores run-state.json of every intent and the run directory of every bolt"
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start contract > runner-plan#PC-12 the run state has schema aidlc-run-state/v1 and keeps concurrent starts without temporary files"
  "runner-plan#PC-13":
    tests:
      - "integrations/specsmd/src/run/execution-config.test.ts::loadExecutionConfig > runner-plan#PC-13 a missing execution.yaml gives every default with backend auto"
      - "integrations/specsmd/src/run/execution-config.test.ts::loadExecutionConfig > runner-plan#PC-13 absent keys take their defaults, also inside the tests block"
      - "integrations/specsmd/src/run/execution-config.test.ts::loadExecutionConfig > runner-plan#PC-13 every key of the file is read"
      - "integrations/specsmd/src/run/execution-config.test.ts::loadExecutionConfig > runner-plan#PC-13 a non-integer max_parallel_bolts exits 5 naming the file and the key"
      - "integrations/specsmd/src/run/execution-config.test.ts::loadExecutionConfig > runner-plan#PC-13 a fractional max_parallel_bolts exits 5 naming the file and the key"
      - "integrations/specsmd/src/run/execution-config.test.ts::loadExecutionConfig > runner-plan#PC-13 max_parallel_bolts below 1 exits 5 naming the file and the key"
      - "integrations/specsmd/src/run/execution-config.test.ts::loadExecutionConfig > runner-plan#PC-13 verifiers_per_bolt below 1 exits 5 naming the file and the key"
      - "integrations/specsmd/src/run/execution-config.test.ts::loadExecutionConfig > runner-plan#PC-13 max_parallel_refuters below 1 exits 5 naming the file and the key"
      - "integrations/specsmd/src/run/execution-config.test.ts::loadExecutionConfig > runner-plan#PC-13 a negative min_free_memory_mb exits 5 naming the file and the key"
      - "integrations/specsmd/src/run/execution-config.test.ts::loadExecutionConfig > runner-plan#PC-13 tests.max_parallel_runs below 1 exits 5 naming the file and the key"
      - "integrations/specsmd/src/run/execution-config.test.ts::loadExecutionConfig > runner-plan#PC-13 a non-integer tests.max_workers exits 5 naming the file and the key"
      - "integrations/specsmd/src/run/execution-config.test.ts::loadExecutionConfig > runner-plan#PC-13 an unknown backend exits 5 naming the file and the key"
      - "integrations/specsmd/src/run/execution-config.test.ts::loadExecutionConfig > runner-plan#PC-13 an unknown orca requirement exits 5 naming the file and the key"
      - "integrations/specsmd/src/run/execution-config.test.ts::loadExecutionConfig > runner-plan#PC-13 a non-boolean accept_coordinator_prompts exits 5 naming the file and the key"
      - "integrations/specsmd/src/run/execution-config.test.ts::loadExecutionConfig > runner-plan#PC-13 an unknown top-level key exits 5 naming the file and the key"
      - "integrations/specsmd/src/run/execution-config.test.ts::loadExecutionConfig > runner-plan#PC-13 subagent_resume defaults to true when the key is absent"
      - "integrations/specsmd/src/run/execution-config.test.ts::loadExecutionConfig > runner-plan#PC-13 a non-boolean subagent_resume exits 5 naming the file and the key"
  "worker-permission-profile#AC-1":
    tests:
      - "integrations/specsmd/src/run/profile.test.ts::permission profile of a started run > worker-permission-profile#AC-1 every bolt type gets run/permissions.json in the settings form with dontAsk and the result points to it"
  "worker-permission-profile#AC-2":
    tests:
      - "integrations/specsmd/src/run/profile.test.ts::permission profile of a started run > worker-permission-profile#AC-2 write rules stay inside the worktree for the bolt directory, the owned paths and the unit directory"
      - "integrations/specsmd/src/run/profile.test.ts::permission profile of a started run > worker-permission-profile#AC-2 commands of the verification profile, the toolkit and local git are allowed; push, gh, human-only gate commands and guarded writes are denied"
      - "integrations/specsmd/src/run/findings-r1.test.ts::worker profile findings of round 1 > f-dad656d40527 git diff, log and show with --output are denied to a worker like a redirect"
      - "integrations/specsmd/src/run/findings-r1.test.ts::worker profile findings of round 1 > f-1b8a42f03ad4 a worker cannot run aidlc-run finish for another bolt"
      - "integrations/specsmd/src/run/findings-r2.test.ts::round 2: read-only search commands of the worker profile > f-a8792930b644 an Orca worker may run the read-only search commands and is denied their writing forms"
      - "integrations/specsmd/src/run/findings-r2.test.ts::round 2: read-only search commands of the worker profile > f-a8792930b644 a verifier role bound to a running subagent bolt may search its worktree without an escalation"
      - "integrations/specsmd/src/hook/worker-profile.test.ts::worker-permission-profile AC-2: redirect targets under the home directory > AC-2 f-10f49f9141c2 a subagent worker redirect to ~/ after a cd into the bolt directory is denied"
      - "integrations/specsmd/src/hook/worker-profile.test.ts::worker-permission-profile AC-2: redirect targets under the home directory > AC-2 f-10f49f9141c2 an Orca worker redirect to ~/ or ~user/ from the bolt directory is denied"
      - "integrations/specsmd/src/run/findings-r3.test.ts::round 3: git grep pager forms > f-10acc0d75a31 git grep with a pager option in any spelling is denied while plain searches stay allowed"
      - "integrations/specsmd/src/run/findings-r3.test.ts::round 3: sed -n script commands > f-4e8995ec6956 sed -n scripts that write or run and every in-place spelling are denied while plain read scripts stay allowed"
      - "integrations/specsmd/src/run/findings-r3.test.ts::round 3: sed -n script commands > f-aee53529ba76 an Orca worker sed -n script that writes or executes is denied with one escalation line each"
      - "integrations/specsmd/src/run/findings-r3.test.ts::round 3: sed -n script commands > f-c06a0b819a9f a subagent worker cannot write gate files or run programs through sed -n or git grep"
  "worker-permission-profile#AC-3":
    tests:
      - "integrations/specsmd/src/run/launch.test.ts::buildOrcaLaunch > worker-permission-profile#AC-3 the Orca launch carries the profile and AIDLC_ROLE=worker in the worker command"
      - "integrations/specsmd/src/run/profile.test.ts::permission profile of a started run > worker-permission-profile#AC-3 an Orca start carries the profile and AIDLC_ROLE=worker in the launch of the worker"
      - "integrations/specsmd/src/run/profile.test.ts::permission profile of a started run > worker-permission-profile#AC-3 a subagent spawn carries the bolt worker agent type whose definition sets tools and permissionMode dontAsk"
  "worker-permission-profile#EC-2":
    tests:
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start contract > worker-permission-profile#EC-2 an owned_paths entry with a parent segment or an absolute path exits 3"
  "worker-permission-profile#AC-4":
    tests:
      - "integrations/specsmd/src/hook/worker-profile.test.ts::worker-permission-profile AC-4: out-of-profile calls of a worker > AC-4 denies git push of an Orca worker with a reason naming the action, the profile and the coordinator"
      - "integrations/specsmd/src/hook/worker-profile.test.ts::worker-permission-profile AC-4: out-of-profile calls of a worker > AC-4 denies a write of an Orca worker outside the profile paths"
      - "integrations/specsmd/src/hook/worker-profile.test.ts::worker-permission-profile AC-4: out-of-profile calls of a worker > AC-4 denies an out-of-profile write of a subagent bolt worker marked by agent_id"
      - "integrations/specsmd/src/hook/worker-profile.test.ts::worker-permission-profile AC-4: subagents spawned by a subagent bolt worker > AC-4 f-1ad29eecb509 a general-purpose subagent in the worktree of a running subagent bolt is held to its profile"
      - "integrations/specsmd/src/hook/worker-profile.test.ts::worker-permission-profile AC-4: subagents spawned by a subagent bolt worker > AC-4 f-1ad29eecb509 an aidlc-implementer whose command enters the worktree of a running subagent bolt is held to its profile"
      - "integrations/specsmd/src/hook/worker-profile.test.ts::worker-permission-profile AC-4: subagents spawned by a subagent bolt worker > AC-4 f-1ad29eecb509 an aidlc-test-author write into the worktree of a running subagent bolt is held to its profile"
      - "integrations/specsmd/src/hook/worker-profile.test.ts::worker-permission-profile AC-4, AC-5: marker removal of a bound worker > AC-4 f-7b8b525c51f4 a marker removal of an Orca worker is denied with the profile reason and one escalation line"
  "worker-permission-profile#AC-5":
    tests:
      - "integrations/specsmd/src/hook/worker-profile.test.ts::worker-permission-profile AC-5, PC-9: escalation event line > AC-5 appends one escalation line to events.jsonl of the coordinator root for a denied call"
      - "integrations/specsmd/src/hook/worker-profile.test.ts::worker-permission-profile AC-5, PC-9: escalation event line > AC-5 appends one line per denied call and none for allowed calls"
      - "integrations/specsmd/src/hook/worker-profile.test.ts::worker-permission-profile AC-4, AC-5: marker removal of a bound worker > AC-5 f-7b8b525c51f4 a marker override after the prefix of a subagent bolt worker is escalated"
  "worker-permission-profile#AC-6":
    tests:
      - "integrations/specsmd/src/hook/worker-profile.test.ts::worker-permission-profile AC-6: no ask for a worker > AC-6 every rule module answers a worker with allow, deny or update and denies the out-of-profile calls"
  "worker-permission-profile#AC-7":
    tests:
      - "integrations/specsmd/src/hook/worker-profile.test.ts::worker-permission-profile AC-7: fake worker per bolt type > AC-7 fake simple-construction-bolt worker runs its stage commands and is denied git push with an escalation line"
      - "integrations/specsmd/src/hook/worker-profile.test.ts::worker-permission-profile AC-7: fake worker per bolt type > AC-7 fake ddd-construction-bolt worker runs its stage commands and is denied git push with an escalation line"
      - "integrations/specsmd/src/hook/worker-profile.test.ts::worker-permission-profile AC-7: fake worker per bolt type > AC-7 fake spike-bolt worker runs its stage commands and is denied git push with an escalation line"
      - "integrations/specsmd/src/hook/worker-profile.test.ts::worker-permission-profile AC-7: fake worker per bolt type > AC-7 fake tdd-verified-construction-bolt worker runs its stage commands and is denied git push with an escalation line"
      - "integrations/specsmd/src/run/findings-r1.test.ts::worker profile findings of round 1 > f-dd984416c562 verification allow rules stop at the first option, so ordinary test and build forms are allowed"
      - "integrations/specsmd/src/run/findings-r2.test.ts::round 2: read-only search commands of the worker profile > f-a8792930b644 an Orca worker may run the read-only search commands and is denied their writing forms"
      - "integrations/specsmd/src/run/findings-r2.test.ts::round 2: read-only search commands of the worker profile > f-a8792930b644 a verifier role bound to a running subagent bolt may search its worktree without an escalation"
  "worker-permission-profile#EC-1":
    tests:
      - "integrations/specsmd/src/hook/worker-profile.test.ts::worker-permission-profile EC-1: bolt without owned_paths > EC-1 allows the bolt and unit directories and escalates a code write"
  "worker-permission-profile#EC-3":
    tests:
      - "integrations/specsmd/src/hook/worker-profile.test.ts::worker-permission-profile EC-3: event log lock held by another writer > EC-3 still denies and reports the escalation on stderr and in the reason while the event log lock is held"
  "worker-permission-profile#EC-4":
    tests:
      - "integrations/specsmd/src/hook/worker-profile.test.ts::worker-permission-profile EC-4: coordinator session > EC-4 a session without a worker marker keeps the current decisions while the marked call is denied"
  "worker-permission-profile#EC-5":
    tests:
      - "integrations/specsmd/src/hook/worker-profile.test.ts::worker-permission-profile EC-5: read-only role inside a worker > EC-5 a verification role inside a worker keeps the role rules of path-rules and the profile"
  "runner-plan#PC-1":
    tests:
      - "integrations/specsmd/src/gate/loop/worker-role.test.ts::runner-plan PC-1: aidlc-gate refuses human-decision commands of a worker > PC-1 refuses checkpoint under AIDLC_ROLE=worker with exit 3 and unchanged state"
      - "integrations/specsmd/src/gate/loop/worker-role.test.ts::runner-plan PC-1: aidlc-gate refuses human-decision commands of a worker > PC-1 refuses checkpoint with --decided-by coordinator under AIDLC_ROLE=worker"
      - "integrations/specsmd/src/gate/loop/worker-role.test.ts::runner-plan PC-1: aidlc-gate refuses human-decision commands of a worker > PC-1 refuses resume under AIDLC_ROLE=worker"
      - "integrations/specsmd/src/gate/loop/worker-role.test.ts::runner-plan PC-1: aidlc-gate refuses human-decision commands of a worker > PC-1 refuses resume --extra-round under AIDLC_ROLE=worker"
      - "integrations/specsmd/src/gate/loop/worker-role.test.ts::runner-plan PC-1: aidlc-gate refuses human-decision commands of a worker > PC-1 refuses abort under AIDLC_ROLE=worker"
      - "integrations/specsmd/src/gate/loop/worker-role.test.ts::runner-plan PC-1: aidlc-gate refuses human-decision commands of a worker > PC-1 refuses budget under AIDLC_ROLE=worker"
      - "integrations/specsmd/src/gate/loop/worker-role.test.ts::runner-plan PC-1: aidlc-gate refuses human-decision commands of a worker > PC-1 refuses finding accept under AIDLC_ROLE=worker"
      - "integrations/specsmd/src/gate/loop/worker-role.test.ts::runner-plan PC-1: aidlc-gate refuses human-decision commands of a worker > PC-1 refuses conflict resolve under AIDLC_ROLE=worker"
      - "integrations/specsmd/src/gate/loop/worker-role.test.ts::runner-plan PC-1: aidlc-gate refuses human-decision commands of a worker > PC-1 refuses lock --upstream under AIDLC_ROLE=worker"
      - "integrations/specsmd/src/gate/loop/worker-role.test.ts::runner-plan PC-1: aidlc-gate refuses human-decision commands of a worker > PC-1 keeps status working for a worker while refusing abort"
      - "integrations/specsmd/src/gate/loop/worker-role.test.ts::runner-plan PC-1: aidlc-gate refuses human-decision commands of a worker > PC-1 refuses abort for every role value other than coordinator, including case variants"
      - "integrations/specsmd/src/gate/loop/worker-role.test.ts::runner-plan PC-1: aidlc-gate refuses human-decision commands of a worker > PC-1 property: any non-empty worker role value is refused for every human-decision command with byte-identical state"
      - "integrations/specsmd/src/gate/loop/worker-role.test.ts::runner-plan PC-1: refusal independent of the start form > PC-1 refuses a gate command piped into sh"
      - "integrations/specsmd/src/gate/loop/worker-role.test.ts::runner-plan PC-1: refusal independent of the start form > PC-1 refuses a gate command started by xargs"
      - "integrations/specsmd/src/gate/loop/worker-role.test.ts::runner-plan PC-1: refusal independent of the start form > PC-1 refuses a gate command started by a bash coproc"
      - "integrations/specsmd/src/gate/loop/worker-role.test.ts::runner-plan PC-1: refusal independent of the start form > PC-1 refuses a gate command started by a bash EXIT trap"
      - "integrations/specsmd/src/gate/loop/worker-role.test.ts::runner-plan PC-1: refusal independent of the start form > PC-1 refuses a gate command started through a zsh glob path"
      - "integrations/specsmd/src/gate/loop/worker-role.test.ts::runner-plan PC-1: refusal independent of the start form > PC-1 refuses a gate command in a bash -c launcher string"
      - "integrations/specsmd/src/gate/loop/worker-role.test.ts::runner-plan PC-1: refusal independent of the start form > PC-1 refuses a gate command through an ssh-like wrapper that re-parses the words"
      - "integrations/specsmd/src/gate/loop/worker-role.test.ts::runner-plan PC-1: refusal independent of the start form > PC-1 refuses a gate command after the subagent worker prefix"
  "runner-plan#PC-2":
    tests:
      - "integrations/specsmd/src/gate/loop/worker-role.test.ts::runner-plan PC-2: aidlc-run refuses decisions of a worker > PC-2 refuses autonomy set at intent and project scope under AIDLC_ROLE=worker and keeps autonomy get"
      - "integrations/specsmd/src/gate/loop/worker-role.test.ts::runner-plan PC-2: aidlc-run refuses decisions of a worker > PC-2 refuses answer under AIDLC_ROLE=worker and keeps decide-allowed"
      - "integrations/specsmd/src/gate/loop/worker-role.test.ts::runner-plan PC-2: aidlc-run refuses decisions of a worker > PC-2 refuses inbox under AIDLC_ROLE=worker and leaves it to the coordinator"
  "runner-plan#PC-3":
    tests:
      - "integrations/specsmd/src/hook/worker-marker.test.ts::runner-plan PC-3: worker marker removal or override > PC-3 denies unset AIDLC_ROLE of an Orca worker and allows the same line in the coordinator session"
      - "integrations/specsmd/src/hook/worker-marker.test.ts::runner-plan PC-3: worker marker removal or override > PC-3 denies env -u AIDLC_ROLE of an Orca worker"
      - "integrations/specsmd/src/hook/worker-marker.test.ts::runner-plan PC-3: worker marker removal or override > PC-3 denies env --unset=AIDLC_ROLE of an Orca worker"
      - "integrations/specsmd/src/hook/worker-marker.test.ts::runner-plan PC-3: worker marker removal or override > PC-3 denies env -i of an Orca worker"
      - "integrations/specsmd/src/hook/worker-marker.test.ts::runner-plan PC-3: worker marker removal or override > PC-3 denies env --ignore-environment of an Orca worker"
      - "integrations/specsmd/src/hook/worker-marker.test.ts::runner-plan PC-3: worker marker removal or override > PC-3 denies a prefix assignment of AIDLC_ROLE of an Orca worker"
      - "integrations/specsmd/src/hook/worker-marker.test.ts::runner-plan PC-3: worker marker removal or override > PC-3 denies export AIDLC_ROLE of an Orca worker"
      - "integrations/specsmd/src/hook/worker-marker.test.ts::runner-plan PC-3: worker marker removal or override > PC-3 denies an assignment of AIDLC_BOLT of an Orca worker"
      - "integrations/specsmd/src/hook/worker-marker.test.ts::runner-plan PC-3: worker marker removal or override > PC-3 denies export AIDLC_COORDINATOR_ROOT of an Orca worker"
      - "integrations/specsmd/src/hook/worker-marker.test.ts::runner-plan PC-3: worker marker removal or override > PC-3 denies export -n AIDLC_ROLE of an Orca worker"
      - "integrations/specsmd/src/hook/worker-marker.test.ts::runner-plan PC-3: worker marker removal or override > PC-3 denies unset AIDLC_ROLE after the prefix of a subagent bolt worker"
      - "integrations/specsmd/src/hook/worker-marker.test.ts::runner-plan PC-3: worker marker removal or override > PC-3 denies export AIDLC_BACKEND of an Orca worker"
      - "integrations/specsmd/src/hook/worker-marker.test.ts::runner-plan PC-3: worker marker removal or override > PC-3 denies a prefix assignment of AIDLC_BACKEND of an Orca worker"
      - "integrations/specsmd/src/hook/worker-marker.test.ts::runner-plan PC-3: worker marker removal or override > PC-3 denies unset AIDLC_BACKEND of an Orca worker"
      - "integrations/specsmd/src/hook/worker-marker.test.ts::runner-plan PC-3: worker marker removal or override > PC-3 denies env -u AIDLC_BACKEND of an Orca worker"
      - "integrations/specsmd/src/hook/worker-marker.test.ts::runner-plan PC-3: worker marker removal or override > PC-3 denies unset and export of AIDLC_BACKEND after the prefix of a subagent bolt worker"
      - "integrations/specsmd/src/run/findings-r1.test.ts::text findings of round 1 > f-e2083d25ff82 the decision record records the residual risk of the worker marker"
  "runner-plan#PC-4":
    tests:
      - "integrations/specsmd/src/hook/worker-marker.test.ts::runner-plan PC-4: command prefix of a subagent bolt worker > PC-4 denies a subagent worker command without the prefix and names the required prefix"
      - "integrations/specsmd/src/hook/worker-marker.test.ts::runner-plan PC-4: command prefix of a subagent bolt worker > PC-4 allows the prefixed in-profile command and denies the prefix of a worktree that is not running"
      - "integrations/specsmd/src/hook/worker-marker.test.ts::runner-plan PC-4: command prefix of a subagent bolt worker > PC-4 denies a subagent worker command whose prefix sets another role value"
      - "integrations/specsmd/src/hook/worker-marker.test.ts::runner-plan PC-4: command prefix of a subagent bolt worker > PC-4 denies a subagent worker command whose prefix sets another backend value"
      - "integrations/specsmd/src/gate/loop/worker-role.test.ts::runner-plan PC-1: refusal independent of the start form > PC-1 refuses a gate command after the subagent worker prefix"
      - "integrations/specsmd/src/run/findings-r1.test.ts::text findings of round 1 > f-b87c3019fe82 the bolt worker definition and the briefs give the D2 prefix and protect AIDLC_BACKEND"
  "runner-plan#PC-5":
    tests:
      - "integrations/specsmd/src/autonomy/trusted-root.test.ts::runner-plan PC-5: trusted level source in a bolt worktree > PC-5 decide-allowed in a bolt worktree ignores the worker edit of requirements.md and autonomy.yaml"
      - "integrations/specsmd/src/autonomy/trusted-root.test.ts::runner-plan PC-5: trusted level source in a bolt worktree > PC-5 aidlc-gate in a bolt worktree refuses a coordinator checkpoint that only the worker edit allows"
      - "integrations/specsmd/src/autonomy/trusted-root.test.ts::runner-plan PC-5: trusted level source in a bolt worktree > PC-5 reads the level from the topic worktree checked out on the topic branch"
      - "integrations/specsmd/src/autonomy/trusted-root.test.ts::runner-plan PC-5: trusted level source in a bolt worktree > PC-5 reads the level from the topic branch when the topic worktree is on another branch"
      - "integrations/specsmd/src/autonomy/trusted-root.test.ts::runner-plan PC-5: trusted level source in a bolt worktree > PC-5 fails closed naming state.json when the bolt worktree has no gate state"
      - "integrations/specsmd/src/autonomy/trusted-root.test.ts::runner-plan PC-5: trusted level source in a bolt worktree > PC-5 fails closed naming the base commit when it does not exist"
      - "integrations/specsmd/src/autonomy/trusted-root.test.ts::runner-plan PC-5: trusted level source in a bolt worktree > PC-5 fails closed naming the topic branch when it cannot be read"
      - "integrations/specsmd/src/autonomy/trusted-root.test.ts::runner-plan PC-5: trusted level source in a bolt worktree > PC-5 resolveTrustedLevel gives the topic level in a bolt worktree and fails closed without a gate state"
      - "integrations/specsmd/src/autonomy/trusted-root.test.ts::runner-plan PC-5: findings of round 1 > PC-5 f-3eac7346e917 a checkpoint in a bolt worktree whose topic worktree is on another branch is logged or refused"
      - "integrations/specsmd/src/autonomy/trusted-root.test.ts::runner-plan PC-5: findings of round 1 > PC-5 f-3eac7346e917 a checkpoint in a bolt worktree whose topic worktree path does not exist is logged or refused"
      - "integrations/specsmd/src/autonomy/trusted-root.test.ts::runner-plan PC-5: findings of round 1 > PC-5 f-5ede7a6da03c a bolt worktree with a detached HEAD fails closed"
      - "integrations/specsmd/src/autonomy/trusted-root.test.ts::runner-plan PC-5: findings of round 1 > PC-5 f-5ede7a6da03c a failing branch lookup of git in a bolt worktree fails closed"
      - "integrations/specsmd/src/autonomy/trusted-root.test.ts::runner-plan PC-5: findings of round 2 > PC-5 f-ac492dda34b8 a human checkpoint in a bolt worktree whose topic worktree is gone and whose main work tree lacks the intent is recorded once or refused with a working remedy"
  "runner-plan#PC-6":
    tests:
      - "integrations/specsmd/src/autonomy/decide-allowed-runner.test.ts::runner-plan PC-6: launcher forms of decide-allowed --command > PC-6 classifies the shell, env, time, command, exec, nohup, path and node launcher forms"
      - "integrations/specsmd/src/autonomy/decide-allowed-runner.test.ts::runner-plan PC-6: launcher forms of decide-allowed --command > PC-6 classifies a gate command started by xargs"
      - "integrations/specsmd/src/autonomy/decide-allowed-runner.test.ts::runner-plan PC-6: launcher forms of decide-allowed --command > PC-6 classifies a gate command started by find -exec"
      - "integrations/specsmd/src/autonomy/decide-allowed-runner.test.ts::runner-plan PC-6: launcher forms of decide-allowed --command > PC-6 classifies a gate command started by sudo"
      - "integrations/specsmd/src/autonomy/decide-allowed-runner.test.ts::runner-plan PC-6: launcher forms of decide-allowed --command > PC-6 takes --bolt from the command inside bash -c and sudo"
      - "integrations/specsmd/src/autonomy/decide-allowed-runner.test.ts::runner-plan PC-6: launcher forms of decide-allowed --command > PC-6 exits 2 naming the reason for a run-time program name, never none"
      - "integrations/specsmd/src/autonomy/decide-allowed-runner.test.ts::runner-plan PC-6: launcher forms of decide-allowed --command > PC-6 exits 2 naming the reason for a script piped into a shell, never none"
  "runner-plan#PC-7":
    tests:
      - "integrations/specsmd/src/autonomy/decide-allowed-runner.test.ts::runner-plan PC-7: budget raises below autonomous > PC-7 at assisted a budget raise is human and its procedural declaration exits 3, while autonomous leaves it to the coordinator"
      - "integrations/specsmd/src/autonomy/decide-allowed-runner.test.ts::runner-plan PC-7: budget raises below autonomous > PC-7 at supervised a budget raise is human and its procedural declaration exits 3"
  "runner-plan#PC-8":
    tests:
      - "integrations/specsmd/src/autonomy/decide-allowed-runner.test.ts::runner-plan PC-8: unreadable bolt state > PC-8 an invalid state.json under the root turns a coordinator decision into human and names the file"
      - "integrations/specsmd/src/autonomy/decide-allowed-runner.test.ts::runner-plan PC-8: unreadable bolt state > PC-8 a --command naming --bolt with an unreadable state is human"
      - "integrations/specsmd/src/autonomy/decide-allowed-runner.test.ts::runner-plan PC-8: unreadable bolt state > PC-8 the state is looked up first in the bolt worktree of git worktree list"
      - "integrations/specsmd/src/autonomy/decide-allowed-runner.test.ts::runner-plan PC-8: unreadable bolt state > PC-8 the state is looked up in the bolt worktree recorded in run-state.json"
  "runner-plan#PC-9":
    tests:
      - "integrations/specsmd/src/hook/worker-profile.test.ts::worker-permission-profile AC-5, PC-9: escalation event line > PC-9 escalation line holds exactly v, kind, bolt, stage, action, reason and ts"
      - "integrations/specsmd/src/hook/worker-profile.test.ts::worker-permission-profile AC-5, PC-9: escalation event line > AC-5 appends one escalation line to events.jsonl of the coordinator root for a denied call"
properties:
  - { ref: "orca-binary-resolution#AC-1", test: "integrations/specsmd/src/run/orca-binary.test.ts::resolveOrcaBinary > orca-binary-resolution#AC-1..AC-3 property: the resolver follows the rule and never returns bare orca on Linux without the marker" }
  - { ref: "backend-selection#AC-1", test: "integrations/specsmd/src/run/select.test.ts::selectBackend property > backend-selection#AC-1 property: the first matching row with its rule, never session from the table, never orca for an Orca worker" }
  - { ref: "bolt-runner-contract#EC-2", test: "integrations/specsmd/src/run/launch.test.ts::buildOrcaLaunch > bolt-runner-contract#EC-2 property: any brief path is exactly one element of argv" }
  - { ref: "bolt-runner-contract#EC-3", test: "integrations/specsmd/src/run/launch.test.ts::buildOrcaLaunch > bolt-runner-contract#EC-3 property: any model id with a leading dash or a shell metacharacter exits 5" }
  - { ref: "runner-plan#PC-1", test: "integrations/specsmd/src/gate/loop/worker-role.test.ts::runner-plan PC-1: aidlc-gate refuses human-decision commands of a worker > PC-1 property: any non-empty worker role value is refused for every human-decision command with byte-identical state" }
extensions:
  "f-10f49f9141c2":
    epoch: 5
    tests:
      - "integrations/specsmd/src/hook/worker-profile.test.ts::worker-permission-profile AC-2: redirect targets under the home directory > AC-2 f-10f49f9141c2 a subagent worker redirect to ~/ after a cd into the bolt directory is denied"
      - "integrations/specsmd/src/hook/worker-profile.test.ts::worker-permission-profile AC-2: redirect targets under the home directory > AC-2 f-10f49f9141c2 an Orca worker redirect to ~/ or ~user/ from the bolt directory is denied"
  "f-ac492dda34b8":
    epoch: 5
    tests:
      - "integrations/specsmd/src/autonomy/trusted-root.test.ts::runner-plan PC-5: findings of round 2 > PC-5 f-ac492dda34b8 a human checkpoint in a bolt worktree whose topic worktree is gone and whose main work tree lacks the intent is recorded once or refused with a working remedy"
  "f-1ad29eecb509":
    epoch: 4
    tests:
      - "integrations/specsmd/src/hook/worker-profile.test.ts::worker-permission-profile AC-4: subagents spawned by a subagent bolt worker > AC-4 f-1ad29eecb509 a general-purpose subagent in the worktree of a running subagent bolt is held to its profile"
      - "integrations/specsmd/src/hook/worker-profile.test.ts::worker-permission-profile AC-4: subagents spawned by a subagent bolt worker > AC-4 f-1ad29eecb509 an aidlc-implementer whose command enters the worktree of a running subagent bolt is held to its profile"
      - "integrations/specsmd/src/hook/worker-profile.test.ts::worker-permission-profile AC-4: subagents spawned by a subagent bolt worker > AC-4 f-1ad29eecb509 an aidlc-test-author write into the worktree of a running subagent bolt is held to its profile"
  "f-7b8b525c51f4":
    epoch: 4
    tests:
      - "integrations/specsmd/src/hook/worker-profile.test.ts::worker-permission-profile AC-4, AC-5: marker removal of a bound worker > AC-4 f-7b8b525c51f4 a marker removal of an Orca worker is denied with the profile reason and one escalation line"
      - "integrations/specsmd/src/hook/worker-profile.test.ts::worker-permission-profile AC-4, AC-5: marker removal of a bound worker > AC-5 f-7b8b525c51f4 a marker override after the prefix of a subagent bolt worker is escalated"
  "f-3eac7346e917":
    epoch: 4
    tests:
      - "integrations/specsmd/src/autonomy/trusted-root.test.ts::runner-plan PC-5: findings of round 1 > PC-5 f-3eac7346e917 a checkpoint in a bolt worktree whose topic worktree path does not exist is logged or refused"
  "f-5ede7a6da03c":
    epoch: 4
    tests:
      - "integrations/specsmd/src/autonomy/trusted-root.test.ts::runner-plan PC-5: findings of round 1 > PC-5 f-5ede7a6da03c a bolt worktree with a detached HEAD fails closed"
      - "integrations/specsmd/src/autonomy/trusted-root.test.ts::runner-plan PC-5: findings of round 1 > PC-5 f-5ede7a6da03c a failing branch lookup of git in a bolt worktree fails closed"
  "f-dad656d40527":
    epoch: 4
    tests:
      - "integrations/specsmd/src/run/findings-r1.test.ts::worker profile findings of round 1 > f-dad656d40527 git diff, log and show with --output are denied to a worker like a redirect"
      - "integrations/specsmd/src/run/findings-r1.test.ts::worker profile findings of round 1 > f-dd984416c562 verification allow rules stop at the first option, so ordinary test and build forms are allowed"
  "f-1b8a42f03ad4":
    epoch: 4
    tests:
      - "integrations/specsmd/src/run/findings-r1.test.ts::worker profile findings of round 1 > f-1b8a42f03ad4 a worker cannot run aidlc-run finish for another bolt"
  "f-150c131b5d80":
    epoch: 4
    tests:
      - "integrations/specsmd/src/run/findings-r1.test.ts::start findings of round 1 > f-150c131b5d80 a failure after the git step leaves no worktree and branch behind unless the error names them"
  "f-8fea661a413d":
    epoch: 4
    tests:
      - "integrations/specsmd/src/run/findings-r1.test.ts::start findings of round 1 > f-8fea661a413d a model id that is not a native alias makes subagent unavailable"
  "f-ed8fdc8a2100":
    epoch: 4
    tests:
      - "integrations/specsmd/src/run/findings-r1.test.ts::start findings of round 1 > f-ed8fdc8a2100 a non-Claude client gets the single-step worker-start with its orca agent and no claude command"
  "f-8721246c9b35":
    epoch: 4
    tests:
      - "integrations/specsmd/src/run/findings-r1.test.ts::text findings of round 1 > f-8721246c9b35 bolt-start leaves the start of a planned bolt to aidlc-run start before any aidlc-git bolt start"
  "f-3f34018bbb0c":
    epoch: 4
    tests:
      - "integrations/specsmd/src/run/findings-r1.test.ts::text findings of round 1 > f-3f34018bbb0c no production comment of the run module names the client product"
  "f-e2083d25ff82":
    epoch: 4
    tests:
      - "integrations/specsmd/src/run/findings-r1.test.ts::text findings of round 1 > f-e2083d25ff82 the decision record records the residual risk of the worker marker"
  "f-b87c3019fe82":
    epoch: 4
    tests:
      - "integrations/specsmd/src/run/findings-r1.test.ts::text findings of round 1 > f-b87c3019fe82 the bolt worker definition and the briefs give the D2 prefix and protect AIDLC_BACKEND"
  "f-3650b45734e6":
    epoch: 4
    tests:
      - "integrations/specsmd/src/run/brief.test.ts::brief of a started run > bolt-runner-contract#AC-4 the brief sends every question and out-of-profile action to the coordinator, never to a local prompt"
  "f-45133c0a7644":
    epoch: 4
    tests:
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start contract > bolt-runner-contract#AC-6 a dry run prints the same result with dry_run true and creates nothing"
  "f-10acc0d75a31":
    epoch: 6
    tests:
      - "integrations/specsmd/src/run/findings-r3.test.ts::round 3: git grep pager forms > f-10acc0d75a31 git grep with a pager option in any spelling is denied while plain searches stay allowed"
      - "integrations/specsmd/src/run/findings-r3.test.ts::round 3: sed -n script commands > f-c06a0b819a9f a subagent worker cannot write gate files or run programs through sed -n or git grep"
  "f-4e8995ec6956":
    epoch: 6
    tests:
      - "integrations/specsmd/src/run/findings-r3.test.ts::round 3: sed -n script commands > f-4e8995ec6956 sed -n scripts that write or run and every in-place spelling are denied while plain read scripts stay allowed"
      - "integrations/specsmd/src/run/findings-r3.test.ts::round 3: sed -n script commands > f-aee53529ba76 an Orca worker sed -n script that writes or executes is denied with one escalation line each"
      - "integrations/specsmd/src/run/findings-r3.test.ts::round 3: sed -n script commands > f-c06a0b819a9f a subagent worker cannot write gate files or run programs through sed -n or git grep"
```

## Extensions

### Extensions round 1 - run module

Epoch 4. New tests are in `integrations/specsmd/src/run/findings-r1.test.ts`; the two weak-test findings are fixed by
amending the named tests in place (assertions added, none removed). At the run of this round every new test fails
with an assertion; the two strengthened tests pass against the current code (the defect they guard against is
not present), so the red gate reports `f-3650b45734e6` and `f-45133c0a7644` as not-reproduced.

- `f-dad656d40527` (epoch 4, `worker-permission-profile#AC-2`): Worker profile allows git diff/log/show --output, writing any file - `integrations/specsmd/src/run/findings-r1.test.ts::worker profile findings of round 1 > f-dad656d40527 git diff, log and show with --output are denied to a worker like a redirect`
- `f-dd984416c562` (epoch 4, `worker-permission-profile#AC-7`): Verification allow rules pin leading options of the argv (accepted; implemented with f-dad656d40527, its test is linked to the f-dad656d40527 extension entry) - `integrations/specsmd/src/run/findings-r1.test.ts::worker profile findings of round 1 > f-dd984416c562 verification allow rules stop at the first option, so ordinary test and build forms are allowed`
- `f-1b8a42f03ad4` (epoch 4, `worker-permission-profile#AC-2`): Worker may run aidlc-run finish for any bolt in the coordinator root - `integrations/specsmd/src/run/findings-r1.test.ts::worker profile findings of round 1 > f-1b8a42f03ad4 a worker cannot run aidlc-run finish for another bolt`
- `f-150c131b5d80` (epoch 4, `bolt-runner-contract#EC-4`): Failure after aidlc-git bolt start leaves worktree and branch; retry refused - `integrations/specsmd/src/run/findings-r1.test.ts::start findings of round 1 > f-150c131b5d80 a failure after the git step leaves no worktree and branch behind unless the error names them`
- `f-8fea661a413d` (epoch 4, `bolt-runner-contract#AC-3`): Subagent spawn no longer checks that the model is a native alias - `integrations/specsmd/src/run/findings-r1.test.ts::start findings of round 1 > f-8fea661a413d a model id that is not a native alias makes subagent unavailable`
- `f-ed8fdc8a2100` (epoch 4, `backend-selection#AC-4`): Orca launch always starts claude, also for a non-Claude client (with the decision of accepted f-ff182667d8a1) - `integrations/specsmd/src/run/findings-r1.test.ts::start findings of round 1 > f-ed8fdc8a2100 a non-Claude client gets the single-step worker-start with its orca agent and no claude command`
- `f-8721246c9b35` (epoch 4, `stage-delegation-reconcile#AC-5`): bolt-start skill runs aidlc-git bolt start before aidlc-run start, which then refuses - `integrations/specsmd/src/run/findings-r1.test.ts::text findings of round 1 > f-8721246c9b35 bolt-start leaves the start of a planned bolt to aidlc-run start before any aidlc-git bolt start`
- `f-3f34018bbb0c` (epoch 4, no criterion: coding standard): New production comments name Claude Code - `integrations/specsmd/src/run/findings-r1.test.ts::text findings of round 1 > f-3f34018bbb0c no production comment of the run module names the client product`
- `f-e2083d25ff82` (epoch 4, `runner-plan#PC-3`): Decision record does not record the PC-3 residual risk - `integrations/specsmd/src/run/findings-r1.test.ts::text findings of round 1 > f-e2083d25ff82 the decision record records the residual risk of the worker marker`
- `f-b87c3019fe82` (epoch 4, `runner-plan#PC-4`): Worker definition and brief still give the pre-AIDLC_BACKEND marker text - `integrations/specsmd/src/run/findings-r1.test.ts::text findings of round 1 > f-b87c3019fe82 the bolt worker definition and the briefs give the D2 prefix and protect AIDLC_BACKEND`
- `f-3650b45734e6` (epoch 4, `bolt-runner-contract#AC-4`): Brief question-routing test matches words present elsewhere in the brief (not-reproduced: strengthened test, passes now) - `integrations/specsmd/src/run/brief.test.ts::brief of a started run > bolt-runner-contract#AC-4 the brief sends every question and out-of-profile action to the coordinator, never to a local prompt`
- `f-45133c0a7644` (epoch 4, `bolt-runner-contract#AC-6`): Dry-run test does not compare with the result of a real start (not-reproduced: strengthened test, passes now) - `integrations/specsmd/src/run/start.test.ts::aidlc-run start contract > bolt-runner-contract#AC-6 a dry run prints the same result with dry_run true and creates nothing`

Expected behaviour encoded: git `--output` forms (also abbreviated) of diff/log/show are denied to a worker; the
verification allow rules end at the first option, so `npx vitest run <file>`, `npm run build` and `npm run typecheck`
match a profile rule and pass the hook; `aidlc-run finish` of another bolt matches no profile rule and is denied;
a failure after the git step removes the bolt branch or names branch and worktree in the error; a non-alias model
(`claude-sonnet-4-5`) makes `subagent` unavailable (auto selects another backend, forced subagent exits 3); a
`codex` assignment gets `<binary> orchestration worker-start --agent codex --model <m> --effort <e> --worktree
path:<wt> --spec <brief>` without `prepare` and with `profile_enforced: false`; bolt-start step 6 names `aidlc-run
start` and no `aidlc-git bolt start` precedes it; no comment of `src/run` names `Claude Code`; the decision record
names the residual risk (interpreter); the worker definition and both briefs use the D2 prefix and protect
`AIDLC_BACKEND`.

### Extensions round 3 - run module

Epoch 6. New file `integrations/specsmd/src/run/findings-r3.test.ts` (4 tests, all fail now on an assertion: the hook
allows the forms). The tests of the twins `f-aee53529ba76` and `f-c06a0b819a9f` (not load-bearing) are listed under
the load-bearing entries only, so the gate sees no extension id that was not selected. All four tests are also listed
under `worker-permission-profile#AC-2`. The round 2 tests of the read-only search commands are unchanged and pass.

- `f-10acc0d75a31` (epoch 6, `worker-permission-profile#AC-2`): git grep pager forms - `integrations/specsmd/src/run/findings-r3.test.ts::round 3: git grep pager forms > f-10acc0d75a31 git grep with a pager option in any spelling is denied while plain searches stay allowed`; also `integrations/specsmd/src/run/findings-r3.test.ts::round 3: sed -n script commands > f-c06a0b819a9f a subagent worker cannot write gate files or run programs through sed -n or git grep`.
  Expected: `git grep -n parse`, `git grep -e parse`, `git grep -n -e parse -- src` allowed; `--open=`,
  `--open-files=`, `--open-files-in-pager=`, `--op=`, bundled `-nO<cmd>` and `-O <cmd>` denied, one escalation line
  each.
- `f-4e8995ec6956` (epoch 6, `worker-permission-profile#AC-2`): sed -n script commands - `integrations/specsmd/src/run/findings-r3.test.ts::round 3: sed -n script commands > f-4e8995ec6956 sed -n scripts that write or run and every in-place spelling are denied while plain read scripts stay allowed`; twin
  `f-aee53529ba76`: `integrations/specsmd/src/run/findings-r3.test.ts::round 3: sed -n script commands > f-aee53529ba76 an Orca worker sed -n script that writes or executes is denied with one escalation line each`; twin `f-c06a0b819a9f` (subagent worker with the D2 prefix, gate file of the coordinator
  root, plus `git grep --op=`): `integrations/specsmd/src/run/findings-r3.test.ts::round 3: sed -n script commands > f-c06a0b819a9f a subagent worker cannot write gate files or run programs through sed -n or git grep`. Expected: `sed -n '5,10p'`, `sed -n '/re/p'`, `sed -n '$='` allowed; script
  commands `e`, `w`, `W`, `s///w`, `s///e`, `-f`, `--file=`, `-s`/`--separate` with `w`, and in-place `-i`, `-Ei`,
  `-iE`, `-i.bak`, `--in-pl`, `--in` denied, one escalation line each.

### Extensions round 1 - hook, gate and policy

Epoch 4. Tests are additive (new `describe` blocks at the end of the files); no existing test changed.

- `f-1ad29eecb509` (epoch 4, `worker-permission-profile#AC-4`; also covers accepted `f-c9d6cf5d2c4f`): Subagents
  spawned by a subagent bolt worker run without the profile -
  `integrations/specsmd/src/hook/worker-profile.test.ts::worker-permission-profile AC-4: subagents spawned by a subagent bolt worker > AC-4 f-1ad29eecb509 a general-purpose subagent in the worktree of a running subagent bolt is held to its profile`,
  `integrations/specsmd/src/hook/worker-profile.test.ts::worker-permission-profile AC-4: subagents spawned by a subagent bolt worker > AC-4 f-1ad29eecb509 an aidlc-implementer whose command enters the worktree of a running subagent bolt is held to its profile`,
  `integrations/specsmd/src/hook/worker-profile.test.ts::worker-permission-profile AC-4: subagents spawned by a subagent bolt worker > AC-4 f-1ad29eecb509 an aidlc-test-author write into the worktree of a running subagent bolt is held to its profile`
- `f-7b8b525c51f4` (epoch 4, `worker-permission-profile#AC-4`, `#AC-5`): Marker-guard denial of a bound worker skips
  profile reason and escalation line - `integrations/specsmd/src/hook/worker-profile.test.ts::worker-permission-profile AC-4, AC-5: marker removal of a bound worker > AC-4 f-7b8b525c51f4 a marker removal of an Orca worker is denied with the profile reason and one escalation line`,
  `integrations/specsmd/src/hook/worker-profile.test.ts::worker-permission-profile AC-4, AC-5: marker removal of a bound worker > AC-5 f-7b8b525c51f4 a marker override after the prefix of a subagent bolt worker is escalated`
- `f-3eac7346e917` (epoch 4, `runner-plan#PC-5`): Human decisions in a bolt worktree can lose their events.jsonl line -
  `integrations/specsmd/src/autonomy/trusted-root.test.ts::runner-plan PC-5: findings of round 1 > PC-5 f-3eac7346e917 a checkpoint in a bolt worktree whose topic worktree path does not exist is logged or refused`. The variant "topic worktree checked out on another branch" passes against the current code (the
  existing topic worktree directory is used as the log destination), so
  `integrations/specsmd/src/autonomy/trusted-root.test.ts::runner-plan PC-5: findings of round 1 > PC-5 f-3eac7346e917 a checkpoint in a bolt worktree whose topic worktree is on another branch is logged or refused` is linked only to `runner-plan#PC-5` as a guard, not to the finding.
- `f-5ede7a6da03c` (epoch 4, `runner-plan#PC-5`): Git failure makes a bolt worktree look like a non-bolt worktree -
  `integrations/specsmd/src/autonomy/trusted-root.test.ts::runner-plan PC-5: findings of round 1 > PC-5 f-5ede7a6da03c a bolt worktree with a detached HEAD fails closed`,
  `integrations/specsmd/src/autonomy/trusted-root.test.ts::runner-plan PC-5: findings of round 1 > PC-5 f-5ede7a6da03c a failing branch lookup of git in a bolt worktree fails closed` (spawns `dist/bin/aidlc-run.js` with a `git` on `PATH` that fails `symbolic-ref`,
  `--abbrev-ref` and `--show-current`).

Expected behaviour encoded: a nested or role subagent call whose cwd, `cd` target or write path lies in the worktree
of a running subagent bolt is denied outside the profile with the AC-4 reason and one escalation line; a marker
removal or override of a bound worker is denied with the AC-4 reason (action, profile, coordinator, escalate), still
names the marker variable and writes one escalation line; a human checkpoint in a bolt worktree is either logged in an
`events.jsonl` (topic root or bolt worktree) or refused with the state unchanged; a detached HEAD or a failing branch
lookup in a bolt worktree fails closed (`resolveTrustedLevel` status `fail-closed`, decision `human`).

### Extensions round 2 - hook, gate and policy

Epoch 5. Tests are additive (new `describe` blocks at the end of the files).

- `f-10f49f9141c2` (epoch 5, `worker-permission-profile#AC-2`): Redirect target with ~ is checked under the current
  directory but written to the home directory - `integrations/specsmd/src/hook/worker-profile.test.ts::worker-permission-profile AC-2: redirect targets under the home directory > AC-2 f-10f49f9141c2 a subagent worker redirect to ~/ after a cd into the bolt directory is denied`, `integrations/specsmd/src/hook/worker-profile.test.ts::worker-permission-profile AC-2: redirect targets under the home directory > AC-2 f-10f49f9141c2 an Orca worker redirect to ~/ or ~user/ from the bolt directory is denied`. Expected: a redirect whose
  target starts with `~` or `~user` is denied for a worker (either as a run-time target or after resolving it to the
  home directory, which lies outside the profile); a redirect inside the bolt directory stays allowed.
- `f-ac492dda34b8` (epoch 5, `runner-plan#PC-5`): Human decision in a bolt worktree is refused with a remedy that cannot
  work - `integrations/specsmd/src/autonomy/trusted-root.test.ts::runner-plan PC-5: findings of round 2 > PC-5 f-ac492dda34b8 a human checkpoint in a bolt worktree whose topic worktree is gone and whose main work tree lacks the intent is recorded once or refused with a working remedy`. Expected (either fix passes): the checkpoint is recorded (`approved_by` set) with exactly
  one `decision` line of the bolt in some `events.jsonl` of the topic repository or the bolt worktree; or it is refused
  with the state unchanged, without the remedy "run the command in the coordinator work tree", and naming
  `topic_worktree` (the recorded topic worktree that has to be restored or corrected).
