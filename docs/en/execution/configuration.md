# Execution and autonomy configuration

[Русский](../../ru/execution/configuration.md)

## 1. Purpose

This reference lists every key of the settings files that control parallel execution: `memory-bank/execution.yaml`,
`memory-bank/autonomy.yaml`, the intent keys `execution.backend` and `autonomy:`, and the personal key `executor`. The
behavior behind the keys is described in [Parallel bolt execution](guide.md) and [Human interface](human-interface.md).

## 2. Files

| File | Committed | Schema | Read by |
|------|-----------|--------|---------|
| `memory-bank/execution.yaml` | yes | `aidlc-execution/v1` (`integrations/specsmd/src/schema/execution.schema.json`) | `aidlc-run` |
| `memory-bank/autonomy.yaml` | yes | `aidlc-autonomy/v1` | `aidlc-run`, `aidlc-gate`, `aidlc-hook` |
| `memory-bank/intents/<intent-id>/requirements.md` | yes | front matter keys `execution.backend`, `autonomy` | `aidlc-run` |
| `memory-bank/model-selection.local.yaml` | no (git-ignored) | `aidlc-models-local/v1` | `aidlc-run`, `aidlc-models` |

A missing file or key takes the default. An unknown key, a value of a wrong type or a value outside the range exits with
code `5` and names the file and the key.

## 3. memory-bank/execution.yaml

| Key | Type | Default | Effect |
|-----|------|---------|--------|
| `schema` | string | none | `aidlc-execution/v1` |
| `backend` | `auto`, `orca`, `subagent`, `session` | `auto` | Backend preference of the project; applies when the intent sets no value; `auto` leaves the choice to the decision table |
| `max_parallel_bolts` | integer, at least 1 | `5` | Largest number of bolts started and not yet integrated; `start` over the limit is refused |
| `verifiers_per_bolt` | integer, at least 1 | `3` | Verifier roles of one bolt that run at the same time |
| `max_parallel_refuters` | integer, at least 1 | `4` | Refuter runs of one bolt that run at the same time |
| `min_free_memory_mb` | integer, at least 0 | `1024` | Free memory below which `start` is refused; `0` disables the check |
| `tests.max_parallel_runs` | integer, at least 1 | `1` | Test runs of all worktrees of the repository that run at the same time (lock slots shared by the worktrees) |
| `tests.max_workers` | integer, at least 1 | `2` | Worker count passed to one test run |
| `orca_required` | mapping bolt id -> list, or `null` | `{}` | Requirements that only an Orca worker meets; values `visible-terminal`, `survive-restart`; a listed bolt starts on `orca` or is refused |
| `accept_coordinator_prompts` | boolean | `false` | `true` allows `subagent` workers while the coordinator is in the permission mode `acceptEdits` or `auto`, where they may prompt |
| `audit_log` | `on` or `off` | `on` | `off` stops the per-action audit records: coordinator events other than question state (decisions, escalations, autonomy changes) are not appended to `events.jsonl`, and run records are not appended to `model-runs.jsonl`. Open questions keep working from `events.jsonl`; metrics and staleness checks report missing data instead of failing |
| `subagent_resume` | boolean | `true` | `true` lets the coordinator continue a `subagent` worker with the answer to its question; `false` delivers the answer through the handoff file to a new run |

```yaml
schema: aidlc-execution/v1
backend: auto
max_parallel_bolts: 5
verifiers_per_bolt: 3
max_parallel_refuters: 4
min_free_memory_mb: 1024
tests:
  max_parallel_runs: 1
  max_workers: 2
orca_required:
  indexer-core-chunking-87d7fac1: [survive-restart]
accept_coordinator_prompts: false
subagent_resume: true
```

## 4. memory-bank/autonomy.yaml

| Key | Type | Default | Effect |
|-----|------|---------|--------|
| `schema` | string | none | `aidlc-autonomy/v1` |
| `default_level` | `supervised`, `assisted`, `autonomous` | `supervised` without the file; `assisted` in the shipped file | Level of every intent without its own `autonomy:` key |
| `history` | list | `[]` | Entries `{from, to, set_by, reason, at}` appended by `aidlc-run autonomy set --project`; comments of the file are kept |
| `notify` | mapping | notifications on, default channel | Notification of pending human questions (section 6) |

```yaml
schema: aidlc-autonomy/v1
default_level: assisted
```

## 5. Backend and level of an intent

| Key | Location | Values | Effect |
|-----|----------|--------|--------|
| `execution.backend` | front matter of `requirements.md` | `auto`, `orca`, `subagent`, `session` | Backend of the intent; an explicit value wins over the personal and project values; `auto` skips the intent and the project setting rows |
| `autonomy` | front matter of `requirements.md` | `supervised`, `assisted`, `autonomous` | Level of the intent; wins over `default_level` |
| `executor` | `memory-bank/model-selection.local.yaml` | `auto`, `orca`, `subagent` | Personal backend; applies after the flag and the intent value and before the project value |

```yaml
---
id: rag-indexing-87d7fac1
execution:
  backend: auto
autonomy: autonomous
---
```

## 6. The notify block

| Key | Type | Default | Effect |
|-----|------|---------|--------|
| `notify.enabled` | boolean | `true` | `false` turns notifications of pending human questions off |
| `notify.command` | non-empty list of strings | none (`notify-send`, else the terminal bell) | Program and arguments, run without a shell with a timeout of 5 seconds; the placeholders `{id}`, `{kind}`, `{bolt}`, `{stage}`, `{question}`, `{intent}` are replaced in each argument |
| `notify.repeat_after_s` | integer, at least 0 | `1800` | Seconds before a pending question is notified again; `0` notifies once |

```yaml
notify:
  enabled: true
  command: [notify-send, "{kind}", "{bolt}: {question}"]
  repeat_after_s: 1800
```

## 7. aidlc-run options

| Command | Option | Effect |
|---------|--------|--------|
| `start <bolt-id>` | `--backend <orca\|subagent\|session>` | Forces the backend |
| `start <bolt-id>` | `--dry-run` | Prints the result and creates nothing |
| `start <bolt-id>` | `--coordinator-mode <mode>` | Permission mode of the coordinator session |
| `finish <bolt-id>` | `--outcome <completed\|failed>` | Outcome of the run (required) |
| `finish <bolt-id>` | `--orca-dispatch <id>` | Orca dispatch whose worker usage is read |
| `finish <bolt-id>` | `--observed-model <model>` | Model reported by the worker |
| `mcp grant` | `--tool <name>` | Human-only: allows one call of a denied MCP write tool in the main session for 15 minutes ([Verification configuration](../verification/configuration.md), section 6.6) |
| all commands | `--json` | Prints a JSON result object on stdout |
| all commands | `--log-level <level>` | Log level on stderr (default `warn`) |

Exit codes: `0` success, `1` internal error or transport failure, `2` invalid arguments, `3` refused (backend
unavailable, scheduler refusal, human-only command for a worker, pending timeout), `5` invalid configuration or
corrupted state.

Start of an Orca worker. `start` installs the dependencies of an isolated bolt worktree that has a `package-lock.json` with
`npm ci`; a failure refuses the start (exit `3`) and names the command, and `--resume` runs the install again when an earlier
one was interrupted. The launch waits with `orca terminal wait --for tui-idle` until the agent is ready before it sends the
task; a timeout is reported to the coordinator and is not ignored. Test processes of a worker do not inherit `AIDLC_ROLE` or
the worker settings, so the green gate gives the same result in a worker terminal and in the coordinator.

## 8. Related documents

- [Parallel bolt execution](guide.md)
- [Human interface](human-interface.md)
- [Git workflow](../git/workflow.md)
- [Model selection configuration](../model-selection/configuration.md)
