---
stage: plan
bolt: model-delegation-executors
created: 2026-10-14T19:58:00Z
---

# Plan - model-delegation-executors

## Objective

Deliver delegation of a stage to its executor (design section 6, FR-8): executor selection (Orca worker, native
subagent, session), the exact Orca launch argument array, the command `aidlc-models delegate`, the `Agent` branch of
`aidlc-hook pre-tool-use` that enforces the resolved model and effort of `aidlc-*` roles, and end-to-end tests with a
stub `orca` and a fixture repository. Covers stories `executor-selection`, `orca-worker-launch`,
`subagent-model-guard-hook`, `delegation-e2e-scenarios`. Reuses the loaders of `src/models/config/**`, the resolution
core `src/models/resolve/**` and the command helpers of `src/models/cli/**` (`loadLayers`, `contextFor`, `loadBolt`,
`resolveForCommand`, `checkStageKey`). Run records are not written (bolt `model-delegation-run-records`).

## Criteria

### executor-selection

- `executor-selection#AC-1`: **Given** personal `executor: auto`, `orca status --json` reachable and `orca worktree current --json` resolving, **When** a stage is delegated, **Then** the executor is `orca`
- `executor-selection#AC-2`: **Given** Orca not reachable, **When** a stage is delegated, **Then** the executor is `subagent` if the client profile has `subagent` and the model matches `native_model_pattern`, else exit 3 with a message
- `executor-selection#AC-3`: **Given** an interactive stage, **When** it is delegated, **Then** the executor is `session` and the output is a recommendation
- `executor-selection#AC-4`: **Given** `--session-model` equal to the resolved model, **When** a non-interactive stage is delegated, **Then** the executor is `session`
- `executor-selection#EC-1`: `orca` binary missing -> treated as unreachable
- `executor-selection#EC-2`: `orca status` times out -> unreachable, note recorded

### orca-worker-launch

- `orca-worker-launch#AC-1`: **Given** executor `orca`, **When** delegate runs, **Then** the array is `orca orchestration worker-start --worktree current --agent <orca_agent> --model <model> [--effort <effort>] --spec <brief path>`
- `orca-worker-launch#AC-2`: **Given** effort mapped to `null`, **When** delegate runs, **Then** `--effort` is absent
- `orca-worker-launch#AC-3`: **Given** a model id failing the id pattern, **When** delegate runs, **Then** exit 5; no command is produced
- `orca-worker-launch#EC-1`: Spec brief path with spaces -> single argument, no shell quoting

### subagent-model-guard-hook

- `subagent-model-guard-hook#AC-1`: **Given** an `Agent` call for `aidlc-implementer` without `model` while a bolt is active, **When** the hook runs, **Then** it allows with `updatedInput` carrying the resolved model and effort
- `subagent-model-guard-hook#AC-2`: **Given** an `Agent` call with a different `model`, **When** the hook runs, **Then** it denies with a reason naming the expected model
- `subagent-model-guard-hook#AC-3`: **Given** no active bolt or a non-`aidlc-*` subagent, **When** the hook runs, **Then** it allows without changes
- `subagent-model-guard-hook#AC-4`: **Given** `.claude/settings.json`, **When** the matcher is read, **Then** it includes `Agent`
- `subagent-model-guard-hook#EC-1`: Resolution fails -> deny with the resolver message

### delegation-e2e-scenarios

- `delegation-e2e-scenarios#AC-1`: **Given** a fixture with project and personal layers and a stub `orca` recording its argv, **When** a stage is delegated with Orca reachable, **Then** the recorded argv equals the expected array
- `delegation-e2e-scenarios#AC-2`: **Given** the stub reporting unreachable, **When** the same stage is delegated, **Then** the subagent decision with the native model is returned
- `delegation-e2e-scenarios#AC-3`: **Given** a personal file marking the tier's only model unavailable, **When** delegated, **Then** the fallback model is used and noted
- `delegation-e2e-scenarios#EC-1`: Stub exits non-zero -> delegate reports the failure, no record of completion

## Design Decisions (fixed for tests and implementation)

D1. **Module layout** (`integrations/specsmd/src/models/delegate/`):
- `types.ts`: `ExecutorKind = "orca" | "subagent" | "session"`; `OrcaProbe { reachable: boolean; notes: string[] }`;
  `ExecutorDecision` (below); `DelegationError` (extends `AidlcError`, code `model-delegation`, exit code 3,
  `GATE_EXIT.FAIL`).
- `executor.ts`: `NATIVE_MODEL_PATTERNS: Record<string, RegExp>` with `alias: /^[a-z]+$/` (Claude Code `Agent`
  accepts aliases only: `opus`, `sonnet`, `haiku`, `fable`; a provider id such as `claude-opus-5-5` does not match);
  `nativeModelPattern(profile): RegExp | null` (from `native_model_kind`; absent or unknown kind -> `null`);
  `probeOrca(options: { cwd; env; run? }): Promise<OrcaProbe>`; `selectExecutor(input): ExecutorChoiceResult`
  (pure; the probe result is an input).
- `orca.ts`: `orcaLaunchArgs({ agent, model, clientEffort, spec }): string[]`; `checkLaunchValue(name, value)`.
- `delegate.ts`: `delegateStage(options): Promise<ExecutorDecision>` (resolve + probe + select + arguments) and
  `launchOrca(decision, options)` (runs the array).
- `command.ts`: `delegateCommand: CommandSpec` registered in `src/models/cli/main.ts` (import plus one array entry).

D2. **Executor selection order** (`selectExecutor`), first match wins:
1. Stage rule of the catalogue has `interactive: true` -> `session`, `recommendation` set (AC-3).
2. `--session-model` equals the resolved model -> `session`, `recommendation` set (AC-4).
3. Personal `executor` is `orca` or `auto` (absent means `auto`) and the profile `executor_kinds` contains `orca` and
   the probe is reachable -> `orca` (AC-1). Personal `executor: orca` with an unreachable probe or a profile without
   `orca` -> `DelegationError` (exit 3) naming the reason; there is no silent fallback for an explicit choice.
4. Personal `executor` is `subagent` or `auto`: profile `executor_kinds` contains `subagent` and the resolved model
   matches the native pattern of the profile -> `subagent` with `spawn = { model, effort }` (AC-2).
5. Otherwise `DelegationError` (exit 3), message names the stage, the model and the reason (no `subagent` kind, or
   the model does not match the native pattern, or no native pattern) and says that an Orca runtime is needed.

The probe runs only when step 3 can apply (not for `session`, not for personal `executor: subagent`).

D3. **Orca probe** (`probeOrca`): `orca status --json` then `orca worktree current --json`, each through
`src/shared/exec.ts` with an argument array, the given `cwd` and `env`, and `timeoutMs: 5000`. Reachable only when both
exit 0 with a JSON object `ok: true`, the status has `result.runtime.reachable === true` and the worktree answer has an
object `result.worktree`. Any other outcome is unreachable with one note: `orca unreachable: <reason>` where reason is
`binary not found` (spawn error `ENOENT`, EC-1), `orca status timed out after 5000 ms` (EC-2), `orca status exited
<n>`, `orca status output is not valid JSON`, `runtime not reachable`, `orca worktree current exited <n>` and so on. A
probe never throws. The executable name is `orca`, looked up through `PATH` of the given `env` (the e2e stub works this
way).

D4. **Launch arguments** (`orcaLaunchArgs`): exactly
`["orca", "orchestration", "worker-start", "--worktree", "current", "--agent", <orca_agent>, "--model", <model>,
...(clientEffort === null ? [] : ["--effort", clientEffort]), "--spec", <spec>]`. `<model>` is the resolved model,
`<orca_agent>` comes from the client descriptor, `<effort>` is the assignment `client_effort` (the effort mapped
through the profile; `null` drops `--effort`, AC-2). Every element is one array element; no shell quoting is applied
(EC-1). Orca's `--spec` takes text; the brief path is passed as that text and the worker reads the file.

D5. **Value checks** (`checkLaunchValue`): the model id must match `MODEL_ID_PATTERN` of `src/models/config/check.ts`
and must not start with `-`; otherwise `ModelsInputError` (exit 5) naming the value, and no array is produced (AC-3).
The same check applies to `orca_agent` and to a non-null `client_effort`. A missing `orca_agent` in the descriptor is a
`ModelConfigError` (exit 5). The leading-dash rule closes the open question of the `model-resolution-core` security
review (an id such as `--x` passed as an executor argument).

D6. **Brief path**: option `--spec <path>`; relative paths resolve against the command `cwd`; default
`<root>/memory-bank/bolts/<bolt>/models/briefs/<stage>.md` (absolute). The file is not created or read by `delegate`.

D7. **Command** `aidlc-models delegate --stage <key> --bolt <id> [--client <id>] [--session-model <model>]
[--spec <path>] [--dry-run] [--json]`:
- Unknown stage -> exit 5 (`checkStageKey`); bolt errors -> exit 5 (`loadBolt`); resolution failure -> exit 3.
- `--json` prints the shared result envelope with `result` = `ExecutorDecision`:
  `{ stage, bolt, client, executor, tier, model, effort, client_effort, argv, spawn, recommendation, notes }` where
  `argv` is the array for `orca` and `null` otherwise, `spawn` is `{ model, effort: client_effort }` for `subagent`
  and `null` otherwise, `recommendation` is a string for `session` and `null` otherwise, `notes` = assignment notes
  (fallback, clamp) followed by probe notes.
- Text output: `executor <kind>`, then `argv` as a JSON array (orca), the spawn model and effort (subagent) or the
  recommendation (session), then `note <text>` lines.
- `--dry-run` never starts anything. Without `--dry-run`, executor `orca` runs the array (argument array, `cwd` of the
  command, `env` of the command, timeout 600 s); exit status 0 -> exit 0 with the decision; non-zero status or spawn
  failure -> exit 1 with a message `orca worker-start failed: exited <n>: <first stderr line>` (EC-1 of
  delegation-e2e-scenarios). Executors `subagent` and `session` print the decision and exit 0 (the orchestrator spawns
  or switches). No run record is written by this bolt in any case.
- Recommendation text: `run stage <key> in the main session on model <model> (effort <effort>)`, followed by
  `; switch the session model from <session> to <model>` when `--session-model` is given and differs.

D8. **Hook rules** (`src/hook/agent-rules.ts`): `checkAgentCall(input: HookInput, root: string, views: GuardView[],
resolve?): Promise<Decision>`:
- Applies only to `toolName === "Agent"` with a string `subagent_type` starting with `aidlc-` and at least one active
  bolt (`discoverActive`); otherwise `ALLOW` without changes (AC-3). With no root (`findWorktreeRoot` null) the hook
  allows.
- Stage key: `verify.<subagent_type without "aidlc-">` (for example `aidlc-implementer` -> `verify.implementer`). A
  role name that is not a catalogue stage key -> `ALLOW` unchanged.
- Resolution: `resolveForCommand({ cwd: root, stage, bolt, client: undefined })` for every active bolt. When the active
  bolts resolve to different models or efforts, deny naming the bolts and their models. Any error of resolution or
  loading -> deny with `aidlc-hook: cannot resolve the model of <subagent_type> for bolt <id>: <message>` (EC-1).
- The resolved model must match the native pattern of the client profile (D1); otherwise deny naming the model and
  that the role needs an Orca worker.
- `tool_input.model` absent -> allow with `updatedInput` = a copy of all fields of `tool_input` plus `model` = resolved
  model and, when `client_effort` is not null and `tool_input.effort` is absent, `effort` = `client_effort` (AC-1).
- `tool_input.model` present and different from the resolved model -> deny with
  `<subagent_type> must run on model <expected> (bolt <id>, stage <key>); got <given>` (AC-2).
- `tool_input.model` equal to the resolved model: `effort` absent and `client_effort` not null -> `updatedInput` with
  the effort added; `effort` present and different from a non-null `client_effort` -> deny naming the expected effort;
  otherwise allow unchanged.
- `Decision` gains a member `{ kind: "update"; updatedInput: Record<string, unknown> }` (`src/hook/types.ts`,
  additive); `src/hook/output.ts` gains `updateDocument(updatedInput)` printing
  `{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"allow","updatedInput":{...}}}`;
  `src/hook/hook-cli.ts` prints it for `kind === "update"`. Coordinator approval for these files: recorded below.
- `pre-tool-use.ts`: an `Agent` branch before the write/Bash logic calls `checkAgentCall`; an internal error in the
  branch denies (an `aidlc-*` role must not run on an unchecked model while a bolt is active).

D9. **Settings matcher** (`subagent-model-guard-hook#AC-4`): `.claude/settings.json` is owned by bolt
`model-delegation-aidlc-wiring` (design section 1). Decision of the coordinator (Egor Morozov, 2026-10-14): not edited
in this bolt, criterion marked `manual`, recorded at CP-C as deferred to `model-delegation-aidlc-wiring`.

D10. **Fixtures**: tests build temporary repositories with `.specsmd/aidlc/model-catalog.yaml` (copied from the
repository or the helpers of `src/models/cli/test-helpers.ts`), `memory-bank/model-selection.yaml` with fixture model
ids, `memory-bank/model-selection.local.yaml`, a `bolt.md`, and for the hook a `verification/state.json` with an active
phase. The e2e stub `orca` is a Node script with mode 0755 placed first on `PATH`; it appends its argv as one JSON line
to a file named by an environment variable and answers `status`/`worktree current` according to a mode variable
(`reachable`, `unreachable`, `fail-start`). Fixture model ids must not appear in `src/**` (no-model-ids test).

## Scope

Profile: `ts`

- `production_globs`: profile default `integrations/specsmd/src/**/*.ts`
- `test_globs`: profile defaults (co-located `*.test.ts`, `test-helpers.*`, `integrations/specsmd/test/**`)
- `stub_files`:
  - `integrations/specsmd/src/models/delegate/types.ts`
  - `integrations/specsmd/src/models/delegate/executor.ts`
  - `integrations/specsmd/src/models/delegate/orca.ts`
  - `integrations/specsmd/src/models/delegate/delegate.ts`
  - `integrations/specsmd/src/models/delegate/command.ts`
  - `integrations/specsmd/src/models/cli/main.ts` (registration of `delegate` only)
  - `integrations/specsmd/src/hook/agent-rules.ts`
  - `integrations/specsmd/src/hook/pre-tool-use.ts` (Agent branch calling the stub only)
  - `integrations/specsmd/src/hook/types.ts` (Decision member only)
  - `integrations/specsmd/src/hook/output.ts` (`updateDocument` stub only)
  - `integrations/specsmd/src/hook/hook-cli.ts` (print branch only)
- Public interfaces touched: command `aidlc-models delegate`; `aidlc-hook pre-tool-use` for tool `Agent` (new output
  document with `updatedInput`); exports of `src/models/delegate/*`; `Decision` union of `src/hook/types.ts`.

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `executor-selection#AC-1` | `src/models/delegate/executor.test.ts` :: selectExecutor > chooses orca when auto and the probe is reachable; probeOrca > reachable when status and worktree answer ok | |
| `executor-selection#AC-2` | `executor.test.ts` :: selectExecutor > chooses subagent when Orca is unreachable and the model is an alias; > exits 3 when the model is not an alias; > exits 3 when the profile has no subagent kind | |
| `executor-selection#AC-3` | `executor.test.ts` :: selectExecutor > chooses session with a recommendation for an interactive stage; `command.test.ts` :: delegate > prints a recommendation for an interactive stage | |
| `executor-selection#AC-4` | `executor.test.ts` :: selectExecutor > chooses session when the session model equals the resolved model | |
| `executor-selection#EC-1` | `executor.test.ts` :: probeOrca > treats a missing binary as unreachable | |
| `executor-selection#EC-2` | `executor.test.ts` :: probeOrca > records a note when orca status times out | |
| `orca-worker-launch#AC-1` | `src/models/delegate/orca.test.ts` :: orcaLaunchArgs > builds the exact worker-start array; `command.test.ts` :: delegate > dry run prints the orca array | |
| `orca-worker-launch#AC-2` | `orca.test.ts` :: orcaLaunchArgs > omits --effort when the effort maps to null | |
| `orca-worker-launch#AC-3` | `orca.test.ts` :: checkLaunchValue > rejects ids failing the pattern; `command.test.ts` :: delegate > exits 5 for a pinned model failing the id pattern | property below |
| `orca-worker-launch#EC-1` | `orca.test.ts` :: orcaLaunchArgs > keeps a spec path with spaces as one argument | |
| `subagent-model-guard-hook#AC-1` | `src/hook/agent-rules.test.ts` :: checkAgentCall > fills the model and effort through updatedInput; `src/hook/pre-tool-use-agent.test.ts` :: runHook > prints updatedInput with every original field | |
| `subagent-model-guard-hook#AC-2` | `agent-rules.test.ts` :: checkAgentCall > denies a different model naming the expected one | |
| `subagent-model-guard-hook#AC-3` | `agent-rules.test.ts` :: checkAgentCall > allows unchanged without an active bolt; > allows unchanged for a subagent outside aidlc | |
| `subagent-model-guard-hook#AC-4` | manual | `.claude/settings.json` owned by `model-delegation-aidlc-wiring` (D9); deferred there |
| `subagent-model-guard-hook#EC-1` | `agent-rules.test.ts` :: checkAgentCall > denies with the resolver message when resolution fails | |
| `delegation-e2e-scenarios#AC-1` | `test/models-e2e/delegation.test.ts` :: delegation e2e > records the expected worker-start argv with Orca reachable | |
| `delegation-e2e-scenarios#AC-2` | `delegation.test.ts` :: delegation e2e > returns the subagent decision with the native model when Orca is unreachable | |
| `delegation-e2e-scenarios#AC-3` | `delegation.test.ts` :: delegation e2e > uses and notes the fallback model when the tier's only model is unavailable | |
| `delegation-e2e-scenarios#EC-1` | `delegation.test.ts` :: delegation e2e > reports a failing worker-start without a completion record | |

Test names above are indicative; the test author fixes the final ids in `vc-02-test-plan.md`.

## Properties

- `orca-worker-launch#AC-1` / `#EC-1`: For any valid agent, model, client effort (or `null`) and any spec string
  (including spaces, quotes and `$`), `orcaLaunchArgs` SHALL return an array whose elements after `--spec` equal the
  spec exactly, contain `--effort` iff the effort is not `null`, and have length 11 or 13.
- `orca-worker-launch#AC-3`: For any string that fails `MODEL_ID_PATTERN` or starts with `-`, `checkLaunchValue`
  SHALL throw an error with exit code 5.
- `subagent-model-guard-hook#AC-1`: For any `tool_input` object without `model`, the `updatedInput` SHALL contain
  every key of `tool_input` with the same value, plus `model`.

## Security Surface

- Entry points: CLI options of `aidlc-models delegate` (`--stage`, `--bolt`, `--client`, `--session-model`, `--spec`);
  hook stdin (`tool_input` of `Agent`: `subagent_type`, `model`, `effort` and arbitrary fields); configuration layers
  and `bolt.md` (pins, frozen assignments) of a possibly cloned repository; stdout of `orca`.
- Trust boundaries: repository content (project rules, bolt pins, frozen assignment) -> process arguments of `orca`;
  hook input from the client -> `updatedInput` sent back; `orca` JSON output -> reachability decision.
- Sinks: `exec` of `orca` (argument arrays only, no shell); hook stdout (deny reason, `updatedInput`); no file writes.
- Risks to check: option injection through a model id, effort or agent starting with `-` (D5); `updatedInput`
  dropping or altering caller fields; fail-open of the Agent branch on internal error (D8: deny); probe hang (5 s
  timeout); path traversal through `--bolt` (handled by `checkBoltId`).

## Loop Overrides

none (project defaults; only `verification.stub_files` is set in `bolt.md`)

## Prior Decisions

- `memory-bank/standards/decision-index.md` does not exist.
- Coordinator decision 2026-10-14 (Egor Morozov): additive edits of `src/hook/types.ts`, `src/hook/output.ts`,
  `src/hook/hook-cli.ts` allowed (bolt `model-delegation-run-records` also adds an optional `HookInput` field in
  `types.ts`; keep the change additive and local); `.claude/settings.json` not edited (D9).
- Brief of the coordinator: a subcommand registration in `src/models/cli/main.ts` stays minimal (one import and one
  array entry) to keep the topic merge simple.

## Decisions of the Verify Stage

Recorded by Egor Morozov (delegated decision policy: recommended option), round 1, 2026-10-15.

D11. `f-2a5befbc2a6f` (Agent call without `model` but with an `effort` different from a non-null client effort): the
stricter behaviour of the implementation is kept - the hook denies naming the expected effort, consistent with the
`model`-present branch and with the story goal "enforce the resolved model and effort". D8 is amended accordingly:
an `effort` present and different from a non-null `client_effort` is denied whether or not `model` is given. A test
locks the `model`-absent, `effort`-different case and the implementation notes record the deviation from the first
wording of D8.

D12. `f-2e678f24d980` (design section 6: effort through `updatedInput` checked in `delegation-e2e-scenarios`): an
end-to-end scenario is added in this bolt under `test/models-e2e/`: the built hook (`aidlc-hook pre-tool-use` through
the launcher or `runHook`) runs against the fixture layers with an active bolt, and the printed `updatedInput` carries
the resolved model and the client effort.

D13. Low findings `f-06f095403e22` (first non-empty stderr line of a failed start), `f-196e8c0b7d07` (probe only when
the client profile has the `orca` kind), `f-e3eb20bd0ea2` (empty or whitespace-only `--spec` is exit 5),
`f-e6e26d187fc2` (cross-bolt mismatch reason names model and effort of each bolt) are fixed in the extra round, each
with a repro test.

D14. `f-5659302e4c78` (info, wording of `executor-selection#AC-2`): deferred to the next inception (qualify AC-2 with
"personal executor auto or subagent"; criterion for an explicit `executor: orca` with Orca unreachable).

D15. Coordinator-approved shared amendment (all parallel bolts): in `integrations/specsmd/src/models/cli/resolve.test.ts`,
test `command line exposes the four commands and rejects wrong usage`, the exact-list assertion becomes
`.toEqual(expect.arrayContaining(["complexity", "doctor", "freeze", "resolve"]))` with the existing
`expect(modelsCliSpec.commands.map((command) => command.name).sort())`, byte-identical to bolt
`model-resolution-discovery`; applied through a `test-wrong` conflict and a lock amendment.
