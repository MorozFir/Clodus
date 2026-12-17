# Evidence: orca-coordinator-handle

- **Question**: When a coordinator terminal is closed and replaced by a new one and a worker sends `ask`, where is the
  message delivered (stale `coordinator_handle` or the new terminal), and how does the new coordinator take over
  pending messages?
- **Answer**: **partial**.
  - Messages are stored in mailboxes, not terminals: a worker's question goes from `dispatch:<id>` to `run:<run_id>`
    and the reply back to `dispatch:<id>` (measured, `orca-reply-wake.md` E1). A question is therefore not lost when
    the coordinator terminal dies; it waits in the Run mailbox.
  - The Run records `coordinator_handle` and `consumer_generation` (measured: `run-create` / `run-show` of
    `run_551fe7317fd2`). The attention notification ("You have N orchestration messages") goes to the recorded
    `coordinator_handle`: coordinator observation of 2026-10-16 — after a coordinator restart the run's
    `coordinator_handle` stayed on the old terminal and notifications went there.
  - Takeover: `orca orchestration run-use --id <run_id>` from the new coordinator terminal binds it to the Run
    (coordinator observation: the 2026-10-16 fix was `run-show --id <run> --json` to compare `coordinator_handle` with
    the current terminal, then `run-use --id <run>`); a consuming `check` then returns the pending FIFO batch, which is
    replayed until acknowledged (guide). Not reproduced here: closing and replacing a coordinator terminal of a Run with
    a live Dispatch needs a dispatched worker, which this worker cannot start (depth limit).
  - Hazard (measured): `run-create` in a terminal re-binds that terminal as coordinator of the new Run
    (`orca-check-wait.md`), so `run-use` / `run-create` must only run in the terminal that is meant to coordinate.
- **Orca version / binary**: 1.4.230, `orca`.

## Transcript

```
$ orca orchestration run-current --json        (18:45Z, before run-create)
{"ok":true,"result":{"run":null}}
$ orca orchestration run-create --objective "…" --json
{"result":{"run":{"id":"run_551fe7317fd2","coordinator_handle":"term_82f1b8b6-25d7-4235-ae04-0ebe4f3a1e50","consumer_generation":1,"legacy":0,"created_at":"2026-10-19T18:46:38Z",…}}}
$ orca orchestration run-show --id run_551fe7317fd2 --json      (18:59Z)
{"result":{"run":{"id":"run_551fe7317fd2","coordinator_handle":"term_82f1b8b6-25d7-4235-ae04-0ebe4f3a1e50","consumer_generation":1,…}}}
$ orca orchestration inbox --limit 200 --json    (read-only; this worker's own messages)
msg_533171055a13 dispatch:ctx_44fe652fa3e3 -> run:run_feed900113b1  question
msg_f94ec0272ac3 run:run_feed900113b1      -> dispatch:ctx_44fe652fa3e3 status "Re: Question"
heartbeats: from_handle term_82f1b8b6-… -> to_handle run:run_feed900113b1, fields sender_pane_key, read, delivered_at, sequence
$ orca orchestration run-use --help
Usage: orca orchestration run-use --id <run_id> [--from <handle>] [--takeover-legacy] [--retry-request <id>] [--json]
Bind this coordinator to an existing Run
Notes: --takeover-legacy must run in the live coordinator agent terminal it binds; it preserves existing worker assignments.
```

## Coordinator observation (reply of 2026-10-19 18:53:34Z)

> Coordinator handle: on 2026-10-16 the run's coordinator_handle stayed on an old terminal after a coordinator restart
> and notifications went there; fix was 'orca orchestration run-show --id <run> --json' to compare with
> term_71ffb348-a200-40f5-b0e6-196502f8e10f and 'orca orchestration run-use --id <run>' to rebind.

## Documentation (version-matched guide, 1.4.230)

- "A Run is a durable namespace and coordinator inbox; it does not schedule or place workers."
- Legacy contract migration, "Read-only inspection and takeover": "Takeover binds the authenticated invoking terminal;
  `--from` cannot nominate another coordinator. It fences only the old coordinator and moves pending mail into current
  Run delivery. It preserves live workers, Tasks, Dispatches, processes, and files. Never take over while the original
  coordinator is actively coordinating."
- "A consuming `check` … replays that exact batch until acknowledged."

## Consequence for `orca-question-bridge` / loop resume

At coordinator start (and after every `--resume`), the runner reads its Runs from `run-state.json`, compares
`run-show --id <run> --json` -> `coordinator_handle` with `$ORCA_TERMINAL_HANDLE`, and runs `run-use --id <run>` when
they differ, then drains the Run with a consuming `check` before waiting. Re-verify with a depth-0 coordinator in
`human-interface-questions-44ef99e2` (close terminal, new terminal, worker `ask`, `run-use`, `check`).
