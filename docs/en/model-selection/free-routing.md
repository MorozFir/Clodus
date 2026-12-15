# Free model routing

[Русский](../../ru/model-selection/free-routing.md)

## 1. Purpose

Free model routing sends the simplest delegated stages to the free models `opencode/*-free` through `opencode run`
instead of the main client. When the free models are unavailable or their limit is exhausted, the stage is re-run once
on the main client and free routing is paused for a cooldown period. Routing is off by default; a project without the
`free_routing` block resolves exactly as before. The general model selection concepts are in [Model selection](guide.md)
and every other key in the [Configuration reference](configuration.md).

## 2. Configuration keys

The block `free_routing` of `memory-bank/model-selection.yaml`:

| Key | Type | Default | Effect |
|-----|------|---------|--------|
| `enabled` | boolean | `false` | Routing is considered only when `true` |
| `stages` | list of stage keys | `construction.worker`, `construction.spike.document`, `construction.tdd.report` | Stages that may be routed |
| `cooldown_minutes` | integer 1..1440 | `60` | Length of the pause after a limit or availability error |
| `models` | list of `opencode/*-free` ids | all models of the tier `free` | Free models that may be used, in preference order |

Unknown keys, an unknown stage key and an excluded stage (section 4) are rejected by validation with a message naming
the key. The client `opencode` is declared in the built-in catalogue; its tier `free` is filled by discovery
(section 9) in `clients.opencode` of the project rules.

Example of the project rules:

```yaml
schema: aidlc-models/v1
default_client: claude-code
clients:
  claude-code:
    tiers:
      fast: { models: [haiku] }
      standard: { models: [sonnet] }
      deep: { models: [opus] }
  opencode:
    tiers:
      free: { models: [opencode/example-free] }
free_routing:
  enabled: true
  stages: [construction.worker, construction.spike.document, construction.tdd.report]
  cooldown_minutes: 60
  models: [opencode/example-free]
```

## 3. Routing rule and reasons

`aidlc-models resolve` returns an `opencode` assignment only when all of these hold; the first failing condition names
the reason:

1. `free_routing.enabled` is `true` and the assignment is not frozen (reason `disabled`);
2. the complexity of the bolt is `low` (reason `complexity`);
3. the stage key is in `free_routing.stages` (reason `not-listed`);
4. the stage is not excluded (reason `excluded`, section 4);
5. the stage runs through the Orca executor; `opencode` has no native subagent executor (reason `client-unavailable`);
6. the tier `free` of `opencode` has a usable model; with `free_routing.models` set, the first model of that list
   that the tier also contains is taken (reason `no-free-model`);
7. no cooldown is active (reason `cooldown`, section 6).

A routed stage has reason `routed` and no effort level. `resolve --json` carries the decision as
`routing: { routed, reason, blocked_until }`; `blocked_until` is set for reason `cooldown` only. A missing `opencode`
binary or profile never fails resolution: the stage resolves on the main client.

## 4. Excluded stages

- `verify.security-verifier` and every stage with `constraints.stages.<key>.min_tier: deep` can not be listed in
  `free_routing.stages`; validation refuses them.
- `construction.worker` is not routed for a bolt of type `tdd-verified-construction-bolt` (reason `excluded`); test
  authoring and implementation stages of that type stay on the main client.

The exclusions win over the stage list.

## 5. Fallback

When a worker on `opencode` ends, the coordinator runs `aidlc-run fallback <bolt-id>` (options for the end state and the
output of the worker: `--output-file` or `--orca-dispatch`). The command classifies the end from the structured JSON
events of `opencode run --format json`:

| Class | Matches | Result |
|-------|---------|--------|
| `limit` | HTTP status 429, rate limit, quota, too many requests | fallback |
| `availability` | model not available or not found, unreachable provider, connection errors, HTTP 502..504 | fallback |
| `other` | anything else, including stage and test failures and plain text without an error event | no fallback |

On `limit` or `availability` the command records the failed attempt, blocks free routing (section 6) and relaunches the
bolt once on the main client, resolved by the ordinary rule, in the same worktree. At most one fallback runs per bolt;
there is no loop between clients. A frozen free assignment is ignored for the relaunch.

## 6. Cooldown and state file

The pause is stored in the local, git-ignored file `memory-bank/model-selection.state.yaml` (schema
`aidlc-models-state/v1`) with `blocked_until` (UTC) and `reason`. While `blocked_until` lies in the future, resolution
behaves as if `enabled` were `false`, with reason `cooldown`. After it passes, the next stage tries `opencode` again.
A missing, corrupt or malformed file counts as no cooldown and never fails resolution. The file is written atomically.

| Command | Effect |
|---------|--------|
| `aidlc-models free block --reason <text>` | Blocks routing for `cooldown_minutes` |
| `aidlc-models free unblock` | Clears the block |

`aidlc-run finish --outcome completed` of a free run clears the block.

## 7. Report fields

Each run record of the fallback carries `fallback_from` (`opencode/<model>` of the failed attempt) and
`fallback_reason` (`limit` or `availability`). `aidlc-models report` prints the table "free usage (by client and model)"
with, per client and model: `runs`, `successful`, `fallback runs` (runs that continued a failed free run) and, for
`opencode`, `fell back` (runs of the model that were continued on the main client). The table is replaced by a
statement when the run record log is off (`audit_log: off`).

## 8. Data handling

Free providers may log requests and use them for their own purposes. Do not route stages that handle confidential
material. The outbound secret scan of the toolkit applies to the prompts of routed stages as for any other stage (see
[Guards](../guards.md)); it finds known shapes only, so keep credentials out of files that a free stage reads.
`opencode` is started with an argument array, never through a shell.

## 9. Discovery

```sh
aidlc-models discover --client opencode
aidlc-models discover --client opencode --probe
```

The command runs `opencode models`, keeps the ids matching `^opencode/.+-free$` and writes them to the tier `free` of
`clients.opencode`. Non-free ids are never written. `--probe` runs `opencode run -m <model> --format json` once per
model. Without the `opencode` binary, routing stays off.
