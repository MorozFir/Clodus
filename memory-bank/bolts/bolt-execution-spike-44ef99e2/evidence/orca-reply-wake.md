# Evidence: orca-reply-wake

- **Question**: A worker sent `orchestration ask` and became idle waiting; when the coordinator sends
  `orchestration reply`, does the worker resume without a manual `terminal send`, with which delay, and what wakes it
  when it does not?
- **Answer**: **partial**.
  - While the worker's `ask` call is still blocking (inside its timeout), the reply returns from `ask` and the worker
    continues in the same turn: measured, 14 s from question to reply (dominated by the coordinator's answer time).
  - After the `ask` timed out and the worker ended its turn (idle), a `reply` did **not** wake it — coordinator
    observation of 2026-10-15 (run of intent `model-selection`), not reproduced here; the working workaround was
    `orca terminal send --terminal <term> --enter --text "<answer>"` (with `--retry-request <id> --wait-submit 30`).
  - Not reproduced in this spike: `ask` requires an active Dispatch (`dispatch_inactive` otherwise) and this worker may
    not start a sub-worker (`nested_worker_depth_exceeded`); the coordinator decided not to change the depth setting
    (ask reply 2026-10-19 18:53:34Z, option a). The `human-interface-questions-44ef99e2` bolt must re-verify idle wake
    from a depth-0 coordinator.
- **Orca version / binary**: 1.4.230, `orca`.

## Experiment E1 — blocking ask answered in time (this worker -> coordinator of `run_feed900113b1`)

```
ask sent 18:53:20.578616590
$ orca orchestration ask --from term_82f1b8b6-25d7-4235-ae04-0ebe4f3a1e50 --question "[decision | bolt bolt-execution-spike-44ef99e2 | stage explore] Orca refused my one probe worker: … Reply a, b or c." --options "a,b,c" --timeout-ms 1800000
Decision: a) (autonomous, coordinator per recommendation) - no global setting change. Record the 3 Orca items as partial, … 
ask returned 18:53:34.651965225
```

Message records (`orca orchestration inbox --limit 200 --json`, read-only):

```
msg_533171055a13 run_feed900113b1 dispatch:ctx_44fe652fa3e3 -> run:run_feed900113b1  question "Question"    created 18:53:20Z
msg_f94ec0272ac3 run_feed900113b1 run:run_feed900113b1      -> dispatch:ctx_44fe652fa3e3 status "Re: Question" created 18:53:34Z
```

The question is addressed from the Dispatch mailbox to the Run mailbox and the reply from the Run to the Dispatch —
not to terminal handles. The `ask` call was run as a background shell command of this session; the session kept
working and was notified when it returned (the client's background-task notification, not an Orca wake).

## Experiment E2 — ask without a Dispatch (probe terminal, 18:48Z)

```
$ orca orchestration ask --run run_551fe7317fd2 --question "probe-q1: choose a or b" --options "a,b" --timeout-ms 300000 --json
-> rejected: dispatch_inactive ("The ask was rejected with dispatch_inactive, because there is no active supervised Dispatch. No question was posted.")
```

## Coordinator observation (cited as given in the reply of 2026-10-19 18:53:34Z, runs `run_feed900113b1` and earlier)

> Reply wake: on 2026-10-15 (run of intent model-selection) an orchestration reply did NOT wake an idle worker; the
> answer had to be sent with 'orca terminal send --terminal <term> --enter --text' (confirmed with --retry-request <id>
> --wait-submit 30).

## Documentation (version-matched guide, 1.4.230)

- Worker contract, "Ask and resume": "A timeout or disconnect leaves the original question pending. Resume its message
  ID; do not create a duplicate question." (`ask --from <worker_handle> --resume <message_id> --timeout-ms 600000`)
- "A successful `orchestration send` proves durable enqueue; its wake or nudge is best-effort attention only and does
  not prove the recipient read or accepted it."
- `orca orchestration ask --help`: "From an active Dispatch, a new question defaults to its owning Run mailbox. Timeout
  leaves the question pending; resume with the original message ID."
- `orca terminal send --help`: "For a text-plus-Enter agent prompt, the result separates input acceptance from observed
  submission and turn start." (receipt stages `input_accepted`, `turn_started`, observed in `orca-permissions.md`).

## Consequence for `orca-question-bridge`

The worker must never end its turn on a pending question: it keeps the `ask` blocking with a long timeout and, on
timeout, immediately runs `ask --resume <message_id>` (no idle state). The coordinator answers with `reply`; if the
worker is observed idle (`orca terminal wait --for tui-idle` / `worker-show`) with a replied question, it sends the
answer with `orca terminal send --terminal <worker> --text "<answer>" --enter --wait-submit 30` and checks the receipt
stage `turn_started`.
