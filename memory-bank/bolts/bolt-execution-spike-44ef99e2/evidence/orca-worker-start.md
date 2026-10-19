# Evidence: orca-worker-start

- **Question**: Can `orchestration worker-start` (`--worktree path:<abs>`, `--agent claude`, `--model`, `--effort`,
  `--spec`) pass extra client arguments or environment to the worker (`--settings <file>`, `--permission-mode`,
  `AIDLC_ROLE=worker`); what exact argv works?
- **Answer**: **partial**.
  - `worker-start` has **no** flag for client arguments, settings, permission mode or environment: `--settings`,
    `--permission-mode`, `--env` are rejected with `invalid_argument` "Unknown flag … for command: orchestration
    worker-start"; the help lists only placement, agent, `--model`, `--effort` and lifecycle flags, and states "How the
    worker runs follows the user's own setting for new agent tabs; there is no flag for it".
  - Custom argv is possible through the documented low-level path: `orca terminal create --worktree <selector>
    --command "<agent command line>"` starts the client with any arguments and environment, and
    `orca orchestration worker-start --terminal <handle> --worktree <selector> --spec …` takes lifecycle ownership of
    that terminal (guide, "Low-level topology"). The first half was verified (below); the second half was refused in
    this experiment only because a worker may not start sub-workers (`nested_worker_depth_exceeded`, depth 2, max 1),
    so its acceptance of a custom-argv terminal is **not verified**.
  - Nested limit: a dispatched worker cannot start a worker (`Sub-worker dispatch is not permitted at depth 2 (max 1)`,
    configurable in the desktop app, Settings -> Orchestration -> "Nested worker depth").
- **Orca version / binary**: 1.4.230, `orca` shim inside the Orca terminal.

## Transcript

Unknown flags (no Run or Task is created; the argv check comes first):

```
$ orca orchestration worker-start --permission-mode default --json
{"id":"local","ok":false,"error":{"code":"invalid_argument","message":"Unknown flag --permission-mode for command: orchestration worker-start","data":{"validFlags":["agent","base-branch","comment","deps","display-name","effort","environment","from","help","json","model","name",…]}}}
$ orca orchestration worker-start --env AIDLC_ROLE=worker --json
… "message": "Unknown flag --env for command: orchestration worker-start" …
$ orca orchestration worker-start --settings /x.json --json
… "message": "Unknown flag --settings for command: orchestration worker-start" …
```

Help (`orca orchestration worker-start --help`, excerpt): `Usage: orca orchestration worker-start (--task <task_id> |
--spec <text>) [--on <saved-environment>] [--worktree <current|selector|new-child|new-top-level>] (--agent <agent> |
--terminal <handle>) [--task-title <text>] [--deps <json_array>] [--parent <task_id>] [--model <id>] [--effort <level>]
[--name <name>] [--repo <selector>] [--base-branch <ref>] [--display-name <text>] [--comment <text>] [--setup
<run|skip|inherit>] [--retry-of <dispatch_id>] [--timeout-ms <n>] [--run <run_id>] [--from <handle>] [--retry-request
<id>] [--json]` and the notes "When reusing --terminal, pass --worktree for that terminal", "--model … --effort
requires --model. … Neither can combine with --terminal.", "How the worker runs follows the user's own setting for new
agent tabs; there is no flag for it and no caller needs to ask."

Custom-argv terminal (scratch worktree `git worktree add --detach /home/morozfir/orca/workspaces/Clodus/spike-scratch-44ef99e2 HEAD`,
listed by `orca worktree list` within 3 s as `70ee6ba4-…::/home/morozfir/orca/workspaces/Clodus/spike-scratch-44ef99e2`):

```
$ orca orchestration run-create --objective "bolt-execution-spike-44ef99e2 probe: …" --json
{"ok":true,"result":{"run":{"id":"run_551fe7317fd2","coordinator_handle":"term_82f1b8b6-25d7-4235-ae04-0ebe4f3a1e50","consumer_generation":1,…}}}
$ orca terminal create --worktree path:/home/morozfir/orca/workspaces/Clodus/spike-scratch-44ef99e2 --title "spike-probe-worker" \
    --command "env AIDLC_ROLE=worker PROBE_DUMP_DIR=<scratchpad>/dumps-orca claude --model sonnet --permission-mode dontAsk --settings <bolt>/experiments/hooks/worker-profile.json" --json
{"ok":true,"result":{"terminal":{"handle":"term_973a2808-dbd2-4439-8aae-bb2d7f525e82","worktreeId":"70ee6ba4-…::/home/morozfir/orca/workspaces/Clodus/spike-scratch-44ef99e2","surface":"visible",…}}}
$ orca terminal read --terminal term_973a2808-… --json   (8 s later)
 ▐▛███▛█   Claude Code v2.1.303 / Sonnet 5.5 · Claude Max / ~/orca/workspaces/Clodus/spike-scratch-44ef99e2
 ⏵⏵ don't ask on (shift+tab to cycle)
```

No workspace-trust prompt appeared (the path is under an already trusted parent). The hooks of that session saw
`AIDLC_ROLE=worker` and `permission_mode: dontAsk` (`orca-hook-input.md`), so model, permission mode, settings file
and environment all reached the client.

Ownership attempt:

```
$ orca orchestration worker-start --spec "TRIVIAL CAPABILITY PROBE …" --terminal term_973a2808-dbd2-4439-8aae-bb2d7f525e82 \
    --worktree path:/home/morozfir/orca/workspaces/Clodus/spike-scratch-44ef99e2 --run run_551fe7317fd2 --json
{"ok":false,"error":{"code":"nested_worker_depth_exceeded","message":"Sub-worker dispatch is not permitted at depth 2 (max 1). Complete this task yourself. …","data":{"effectsApplied":false,"nextSteps":["Do the work in this terminal instead of dispatching a sub-worker.","To allow deeper nesting, open Settings → Orchestration in the Orca desktop app and raise \"Nested worker depth\"."],…}}}
```

The coordinator decided (ask reply 18:53:34Z, option a) not to change the global setting; the gap stays open. Raw
receipts: `experiments/raw/orca-run-create.json`, `orca-terminal-create.json`, `orca-worker-start.json`.

## Documentation (version-matched guide, `orca skills get orchestration --full`, 1.4.230)

"Low-level topology": "Load this reference only when `worker-start` cannot express required custom argv or terminal
topology. … `ORCA terminal create --worktree active --title <task_name> --command "<agent_command>" --json` … Use
`worker-start --terminal <handle>` when lifecycle ownership of an existing agent terminal is required. … never use it
to route around the nested-depth limit". "A model or effort is not custom argv: `worker-start --model --effort` carries
them". Coordinator loop: "a nested worker must respect `nested_worker_depth_exceeded`; creating another Run does not
reset depth."

## Consequence for the runner

The Orca backend launches a bolt worker in two steps: `terminal create --worktree path:<bolt worktree> --command "env
AIDLC_ROLE=worker claude --model <m> --effort <e> --permission-mode dontAsk --settings <profile>"`, then
`worker-start --terminal <handle> --worktree path:<bolt worktree> --spec <brief>` from the coordinator (depth 0). The
second step must be verified from a depth-0 coordinator in `bolt-execution-runner-44ef99e2`. A bolt worker cannot
start Orca sub-workers (depth limit 1), so its verification roles run as subagents inside the worker
(`subagent-nested.md`).
