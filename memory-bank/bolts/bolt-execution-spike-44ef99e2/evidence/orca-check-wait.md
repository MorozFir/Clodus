# Evidence: orca-check-wait

- **Question**: Does a coordinator's `orchestration check --wait` (with and without timeout) return on `ask`,
  escalation and `worker_done` without polling; timeout and exit behaviour; are events delivered once or replayed; are
  messages visible without `check --all`?
- **Answer**: **partial**.
  - Timeout: measured. `--wait --timeout-ms 20000` with no message returned after 20.3 s with exit code 0 and
    `"timedOut": true, "messages": [], "count": 0`; keepalive lines `{"_keepalive":true,"_heartbeat":true,"elapsedMs":15003,"deadlineMs":20000}`
    every 15 s on stderr. Without `--timeout-ms` not measured (a `--timeout-ms 300000` wait started 18:48:21Z was stopped after about 80 s
    with no event; it emitted keepalives at 15, 30 and 45 s).
  - Type filter: measured. A `status` message that arrived in the Run mailbox (Orca's conversion of a rejected
    escalation) did **not** wake a waiter filtered on `question,escalation,worker_done` (the 90 s wait timed out), and
    `check --peek` showed it afterwards (`"read": 0`, `"delivered_at": null`).
  - Return on `ask`, escalation, `worker_done`; replay; visibility: **not measured here** (no Dispatch could be
    created, see `orca-worker-start.md`). Coordinator observation (reply of 2026-10-19 18:53:34Z): `check --wait
    --types worker_done,escalation,question` returned on each ask of run `run_feed900113b1` (CP-A asks of three
    workers and this worker's ask); heartbeat messages are delivered too and the coordinator terminal is notified
    ("You have N orchestration messages") for every heartbeat; an unacknowledged delivery is replayed to the next
    `check`.
  - Visibility without `--all`: by the guide, a consuming `check` returns the bound Run's oldest FIFO batch (up to 50)
    and replays it until `--ack`; `--peek`/`--all` are read-only. The requirement's "asks visible only with `check
    --all`" matches the case where `check` runs in a terminal bound to a different Run (see below).
  - New finding: `run-create` re-binds the calling terminal. After this worker ran `run-create`, its own follow-up
    `check --terminal <self>` read the new Run (`run_551fe7317fd2`) instead of its Dispatch, and
    `check --terminal <self> --run run_feed900113b1` was refused ("This coordinator terminal is bound to
    run_551fe7317fd2, not run_feed900113b1"). Lifecycle `send` with explicit Task/Dispatch ids still worked; follow-ups
    to `dispatch:ctx_44fe652fa3e3` remained readable with `inbox` (read-only).
- **Orca version / binary**: 1.4.230, `orca`.

## Transcript

```
$ orca orchestration check --terminal term_82f1b8b6-… --json             (18:31Z, before run-create)
{"ok":true,"result":{"runId":"run_feed900113b1","dispatchId":"ctx_44fe652fa3e3","deliveryId":null,"messages":[],"count":0,"replayed":false,"acknowledged":null,"timedOut":false,"cancelled":false,"connectionLost":false,…}}
$ orca orchestration run-create --objective "…probe…" --json               (18:46:37Z) -> run_551fe7317fd2, coordinator_handle term_82f1b8b6-…
$ orca orchestration check --terminal term_82f1b8b6-… --json             (18:46:45Z)
… "runId": "run_551fe7317fd2", "count": 0 …                                 (no dispatchId any more)

$ orca orchestration check --run run_551fe7317fd2 --wait --types "question,escalation,worker_done" --timeout-ms 20000 --json   (18:49:50.17Z)
stdout: {"ok":true,"result":{"runId":"run_551fe7317fd2","deliveryId":null,"messages":[],"count":0,"acknowledged":null,"timedOut":true,"cancelled":false,"connectionLost":false,…}}
stderr: {"_keepalive":true,"_heartbeat":true,"elapsedMs":15003,"deadlineMs":20000}
exit=0 at 18:50:10.50Z

$ orca orchestration send --to run:run_551fe7317fd2 --type escalation --subject "probe escalation" --body "…" --json   (from this worker)
{"ok":false,"error":{"code":"dispatch_run_mismatch","message":"Dispatch ctx_44fe652fa3e3 belongs to Run run_feed900113b1, not run_551fe7317fd2. …"}}

(probe terminal, no Dispatch) $ orca orchestration send --to run:run_551fe7317fd2 --type escalation --subject "probe escalation" --body "spike test, no action needed" --json
{"id":"local","ok":false,"error":{"code":"sender_not_assignee","message":"No active Dispatch belongs to this message sender."}}   exit 1
waiter: check --run run_551fe7317fd2 --wait --types "question,escalation,worker_done" --timeout-ms 90000  (18:51:27Z) -> timedOut true at 18:52:58Z

$ orca orchestration check --terminal term_82f1b8b6-… --peek --json
{"result":{"runId":"run_551fe7317fd2","messages":[{"id":"msg_ca47f20619df","from_handle":"term_973a2808-…","to_handle":"run:run_551fe7317fd2","subject":"Rejected escalation: probe escalation","body":"Orca rejected this escalation: No active Dispatch belongs to this message sender.\n\nOriginal body:\nspike test, no action needed","type":"status","priority":"high","payload":"{\"_orcaLifecycleRejection\":{\"code\":\"sender_not_assignee\",…}}","created_at":"2026-10-19T18:51:39Z","delivered_at":null}],"count":1}}

$ orca orchestration check --terminal term_82f1b8b6-… --run run_feed900113b1 --json
… "message": "This coordinator terminal is bound to run_551fe7317fd2, not run_feed900113b1. …"
```

The first 300 s wait (18:48:21Z) captured its keepalive lines in the stdout file; the second capture shows them on
stderr as `check --help` states. The difference was not investigated; consumers should drop lines with
`_keepalive` on both streams. Raw: `experiments/raw/cw2.out`, `cw2.stderr`.

## Documentation (version-matched guide and `check --help`, 1.4.230)

- `check --help`: "--wait: block until a matching message arrives or --timeout-ms expires. Emits JSON keepalive lines
  to stderr every 15s …"; "--types is the wake condition for --wait; a returned Delivery is always the whole FIFO
  batch, so it is never filtered by type."; "A bound Run replays the same Delivery until --ack or all its messages are
  marked read, even with --types; process every message before acknowledging."
- Guide, "Coordinator delivery loop": "A consuming coordinator `check` returns the bound Run's oldest FIFO Delivery, up
  to 50 messages, and replays that exact batch until acknowledged. … `--peek` and `--all` are read-only inspection,
  not progress through the coordinator inbox. An empty wait or timeout is a checkpoint."

## Consequence for the requirement assumption

"Orca `check --wait` and a Monitor-style wait give event-driven waiting": **confirmed** for Orca (blocking wait with
type filter and timeout, return on asks observed by the coordinator), with mitigations: run `check --wait` as a
background command with a timeout, process and `--ack` each batch, keep waits rolling. A coordinator that is itself a
dispatched worker must not call `run-create` in the terminal that receives its own follow-ups (it re-binds the
terminal); nested runs belong to depth-0 coordinators only.
