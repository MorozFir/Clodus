# Model configuration reference

[Русский](../../ru/model-selection/configuration.md)

## 1. Purpose

This reference lists every key of the three configuration files of model selection with its type, default and effect,
the candidate file of model discovery, the `models` block of `bolt.md`, the frozen assignment and run record files, the
validation rules, every `aidlc-models` command with its options, output and exit codes, and the hook wiring. The
concepts and the resolution order are explained in [Model selection](guide.md).

## 2. Files

| File | Owner | Schema | Content |
|------|-------|--------|---------|
| `.specsmd/aidlc/model-catalog.yaml` | toolkit (overlay of the vendored flow) | `aidlc-models-catalog/v1` | Built-in stages and client descriptors (section 4) |
| `memory-bank/model-selection.yaml` | project | `aidlc-models/v1` | Project rules (section 5) |
| `memory-bank/model-selection.local.yaml` | developer, git-ignored | `aidlc-models-local/v1` | Personal settings (section 6) |
| candidate file, any path | developer | `aidlc-models-candidates/v1` | Confirmed candidates of `discover` (section 7) |
| `memory-bank/bolts/<bolt-id>/bolt.md`, key `models` | bolt | none | Complexity level and pin (section 8) |
| `memory-bank/bolts/<bolt-id>/models/assignment.json` | `aidlc-models freeze` | `aidlc-model-assignment/v1` | Frozen assignment (section 9) |
| `memory-bank/bolts/<bolt-id>/model-runs.jsonl`, `memory-bank/intents/<intent-id>/model-runs.jsonl` | `aidlc-models record`, `aidlc-hook subagent-stop` | `aidlc-model-run/v1` | Run records (section 10) |
| `memory-bank/bolts/<bolt-id>/model-runs.state.json` | `aidlc-hook subagent-stop`, git-ignored | none | Transcript messages already counted per transcript and run id, so that each role run is recorded once |
| `integrations/specsmd/src/schema/models-project.schema.json`, `models-local.schema.json`, `model-run.schema.json` | toolkit | JSON Schema 2020-12 | Published schemas of the project file, the personal file and the run record |

The catalogue is required; a missing catalogue is a configuration error. A missing project or personal file is an
empty layer. The files are validated whenever a command or the hook reads them (section 11).

## 3. Scales

| Scale | Values (ordered) |
|-------|------------------|
| Tier | `fast`, `standard`, `deep` |
| Effort | `low`, `medium`, `high`, `max` |
| Complexity | `low`, `medium`, `high` |
| Risk flag | `security`, `data-migration`, `public-interface` |

Model ids match `^[A-Za-z0-9._:/@-]+$`. A model id used in a launch or in a pin must not start with `-`.

## 4. Built-in catalogue

### 4.1 Top-level keys

| Key | Type | Required | Effect |
|-----|------|----------|--------|
| `schema` | string | yes | Must be `aidlc-models-catalog/v1` |
| `tier_effort` | mapping tier -> effort | yes, all three tiers | Effort when neither a layer, the stage entry nor an `effort_by_complexity` map sets one; shipped `{ fast: low, standard: medium, deep: high }` |
| `effort_by_complexity` | mapping `low`, `medium`, `high` -> effort (all three) | no | Effort of a stage without a declared effort, by the bolt level; shipped `{ low: medium, medium: medium, high: high }`; `tier_effort` applies only without it |
| `clients` | mapping client id -> descriptor | yes | Capability descriptors (4.2); the first entry is the client of last resort |
| `stages` | mapping stage key -> entry | yes | Built-in stages (4.3); keys `<phase>.<stage>` or `<phase>.<scope>.<stage>` in lower-case kebab segments |

### 4.2 Client descriptor

| Key | Type | Required | Effect |
|-----|------|----------|--------|
| `executor_kinds` | non-empty list of strings | yes | Executors the client supports: `subagent`, `orca` |
| `orca_agent` | string | no | Value of `--agent` of an Orca worker; required when the `orca` executor is chosen |
| `native_model_kind` | string | no | Model values the native delegation accepts; `alias` = `^[a-z]+$`; absent or unknown = no native delegation |
| `list_command` | `null` or non-empty list of strings | yes | Argument array that prints the models of the client (20 s timeout) |
| `probe_command` | non-empty list of strings | no | Argument array of one minimal call; `{model}` is replaced by the candidate id; required for `discover --probe` |
| `list_filter` | string (regular expression) | no | Discovery keeps only listed ids that match it |
| `list_tier` | tier or `free` | no | Tier that receives the ids kept by `list_filter` |
| `probe_format` | `json-events` | no | The probe prints JSON lines; an `error` event fails the probe even with exit code 0 and only its class name is recorded |

The keys `models`, `tiers` and `effort` are rejected in a descriptor: model data belongs to the project and personal
layers. Shipped descriptors:

```yaml
clients:
  claude-code:
    executor_kinds: [subagent, orca]
    orca_agent: claude
    native_model_kind: alias
    list_command: null
    probe_command: [claude, -p, --model, "{model}", --max-turns, "1", --output-format, json, "Reply with: ok"]
  codex:
    executor_kinds: [orca]
    orca_agent: codex
    list_command: null
    probe_command: [codex, exec, -m, "{model}", "Reply with: ok"]
  opencode:
    executor_kinds: [orca]
    orca_agent: opencode
    list_command: [opencode, models]
    list_filter: "^opencode/.+-free$"
    list_tier: free
    probe_command: [opencode, run, -m, "{model}", --format, json, "Reply with: ok"]
    probe_format: json-events
```

### 4.3 Stage entry

| Key | Type | Effect |
|-----|------|--------|
| `tier` | tier | Fixed tier of the stage |
| `by_complexity` | mapping `low`, `medium`, `high` -> tier (all three) | Tier by the bolt level |
| `effort` | effort | Effort of the stage; default `effort_by_complexity[level]` of the catalogue, else `tier_effort` of the resolved tier |
| `interactive` | boolean | `true`: the stage runs in the main session (the stage is not delegated); default `false` |

Exactly one of `tier` and `by_complexity` is required. The shipped table is listed in
[Model selection, section 3.3](guide.md#33-stage-keys-and-the-built-in-catalogue). The catalogue is an overlay of the
vendored AI-DLC flow (listed in `third_party/specsmd/UPSTREAM.yaml`); projects override it through their rules, not by
editing it.

## 5. Project rules

### 5.1 Top-level keys

| Key | Type | Default | Effect |
|-----|------|---------|--------|
| `schema` | string | required | Must be `aidlc-models/v1` |
| `default_client` | non-empty string | first client of the catalogue | Client when neither `--client` nor the personal `client` is given |
| `on_unavailable` | `nearest-higher`, `nearest-lower`, `fail` | `nearest-higher` | Tier walk when no candidate of the resolved tier is usable |
| `discovery.max_age_days` | integer >= 1 | `30` | Age of `discovered_at` after which `doctor` warns; required when `discovery` is present |
| `effort_by_complexity` | mapping, any subset of `low`, `medium`, `high` -> effort | none | Effort by the bolt level for stages without a declared effort; overrides the catalogue map |
| `clients` | mapping client id -> profile | `{}` | Discovered client profiles (5.2); written by `discover`, editable by hand |
| `stages` | mapping stage key -> rule | `{}` | Stage overrides (5.3); keys must be catalogue keys |
| `constraints` | mapping | no bounds, no lists | Tier bounds and model lists (5.4) |
| `prices` | mapping model id -> price | `{}` | USD per one million tokens (5.5) |

### 5.2 Client profile

| Key | Type | Required | Effect |
|-----|------|----------|--------|
| `discovered_at` | string, ISO 8601 UTC | no | Time of the last discovery; read by `doctor` |
| `tiers` | mapping with the three tiers | yes, every tier | Per tier `{ models: [<id>, ...] }` (ordered, no duplicates) or `{ unsupported: true }`; an empty list needs `unsupported: true` |
| `effort` | mapping effort -> non-empty string | no | Client value of each abstract effort level; a missing level gives client effort `null` |
| `models` | mapping model id -> provenance | no | `source` (`list`, `docs`, `manual`), `probe` (`ok`, `skipped`, `failed:<code or reason>`), `effort` (list of supported levels) |

### 5.3 Stage rule (project and personal)

| Key | Type | Effect |
|-----|------|--------|
| `tier` | tier | Tier of the stage at every level |
| `by_complexity` | mapping `low`, `medium`, `high` -> tier (all three) | Tier by the bolt level |
| `effort` | effort | Effort of the stage; wins over both `effort_by_complexity` maps and over the effort declared by the catalogue |
| `model` | model id | Explicit model; still subject to constraints and availability |
| `interactive` | boolean | Accepted; executor selection reads the flag of the catalogue only |

`tier` and `by_complexity` are mutually exclusive in one rule; a rule may set neither (for example only `effort`).

### 5.4 Constraints

| Key | Type | Default | Effect |
|-----|------|---------|--------|
| `constraints.stages.<key>.min_tier` | tier | `fast` | Lower bound of the tier of the stage |
| `constraints.stages.<key>.max_tier` | tier | `deep` | Upper bound; `min_tier` above `max_tier` is an error |
| `constraints.forbidden_models` | list of model ids | `[]` | Never selected |
| `constraints.allowed_models` | list of model ids or `null` | `null` (all) | Only these are selected |

### 5.5 Prices

| Key | Type | Effect |
|-----|------|--------|
| `prices.<model>.input` | number >= 0 | USD per one million input tokens |
| `prices.<model>.output` | number >= 0 | USD per one million output tokens |

A model without a price has cost `unknown` in summaries and reports.

### 5.6 Example

```yaml
schema: aidlc-models/v1
default_client: claude-code
on_unavailable: nearest-higher
discovery: { max_age_days: 30 }
clients:
  claude-code:
    discovered_at: 2026-10-16T09:00:00Z
    tiers:
      fast: { models: [haiku] }
      standard: { models: [sonnet] }
      deep: { models: [opus, sonnet] }
    effort: { low: low, medium: medium, high: high, max: max }
    models:
      opus: { source: docs, probe: ok, effort: [low, medium, high, max] }
      sonnet: { source: docs, probe: ok, effort: [low, medium, high, max] }
      haiku: { source: manual, probe: ok, effort: [low, medium, high] }
  codex:
    tiers:
      fast: { unsupported: true }
      standard: { models: [model-standard-id] }
      deep: { models: [model-deep-id] }
stages:
  verify.implementer: { by_complexity: { low: standard, medium: standard, high: deep } }
  inception.units: { tier: deep, effort: high }
constraints:
  stages:
    verify.security-verifier: { min_tier: deep }
  forbidden_models: []
  allowed_models: null
prices:
  opus: { input: 15, output: 75 }
  sonnet: { input: 3, output: 15 }
  haiku: { input: 1, output: 5 }
```

## 6. Personal settings

| Key | Type | Default | Effect |
|-----|------|---------|--------|
| `schema` | string | required | Must be `aidlc-models-local/v1` |
| `client` | non-empty string | project `default_client` | Client of the developer |
| `executor` | `auto`, `orca`, `subagent` | `auto` | `auto`: the decision table of `aidlc-run start`; `orca`, `subagent`: personal backend override (rule `personal-override`), refused with exit `3` when unavailable |
| `available_models` | list of model ids or `null` | `null` (all) | Models the developer can use; one list for all clients |
| `unavailable_models` | list of model ids | `[]` | Models the developer cannot use; an id in both lists is an error |
| `clients.<client>.tiers.<tier>` | `{ models: [...] }` or `{ unsupported: true }` | none | Replaces the candidate list of the tier of the project profile |
| `tiers.<tier>.effort` | effort | none | Effort of the tier when no layer sets the effort of the stage |
| `stages` | mapping stage key -> rule | `{}` | Personal stage overrides, same keys as 5.3 |

Rejected keys: `constraints`, `prices`, `on_unavailable`, `default_client` (message
`allowed only in memory-bank/model-selection.yaml, not in the personal file`) and any key whose name matches
`/(key|token|secret|password)/i` at any depth (the value is never printed).

```yaml
schema: aidlc-models-local/v1
client: claude-code
executor: auto
available_models: null
unavailable_models: [opus]
clients:
  claude-code:
    tiers:
      deep: { models: [sonnet] }
tiers:
  deep: { effort: max }
stages:
  construction.ddd.technical-design: { tier: standard, effort: high }
```

One model for every tier (a developer who has access to a single model): list it as the only candidate of each tier.

```yaml
schema: aidlc-models-local/v1
clients:
  claude-code:
    tiers:
      fast: { models: [sonnet] }
      standard: { models: [sonnet] }
      deep: { models: [sonnet] }
```

With this file every stage resolves to `sonnet`; tiers and efforts are still resolved, so `doctor` shows the effort of
each stage. The `Agent` guard of the hook keeps enforcing the assigned model for the verification roles.

## 7. Candidate file

| Key | Type | Required | Effect |
|-----|------|----------|--------|
| `schema` | string | yes | Must be `aidlc-models-candidates/v1` |
| `client` | string | no | Must equal `--client` when present |
| `effort` | mapping effort -> non-empty string | no | Effort map of the client written to the profile; without it the map is the identity over the supported levels of the candidates |
| `models` | list of entries | yes | Candidates |
| `models[].id` | model id | yes | Model id or alias |
| `models[].tier` | tier or non-empty list of tiers | yes | Tiers whose candidate list gets the model, in file order |
| `models[].effort` | list of effort levels | no | Supported effort levels |
| `models[].doc_url` | `http` or `https` URL | no | Documentation the entry was taken from |
| `models[].source` | `docs`, `manual` | no, default `docs` | Provenance recorded in the profile |

A repeated id adds new tiers to the earlier entry; a repeated tier is reported as `duplicate: <id>`. The file may be
YAML or JSON.

```yaml
schema: aidlc-models-candidates/v1
client: claude-code
effort: { low: low, medium: medium, high: high, max: max }
models:
  - id: opus
    tier: deep
    effort: [low, medium, high, max]
    doc_url: https://docs.example.com/models
  - id: sonnet
    tier: [standard, deep]
    effort: [low, medium, high, max]
    doc_url: https://docs.example.com/models
  - id: haiku
    tier: fast
    effort: [low, medium, high]
    source: manual
```

Output of a `list_command`: a JSON array of ids or of objects `{ id, tier?, effort? }`, or one id per line (blank lines
and lines starting with `#` are skipped). Listed models get source `list`.

## 8. The models block of bolt.md

| Key | Type | Written by | Effect |
|-----|------|------------|--------|
| `models.complexity.level` | complexity | `complexity` | Level used by resolution; default `medium` |
| `models.complexity.source` | `rubric`, `override`, `defaulted` | `complexity` | How the level was obtained |
| `models.complexity.score` | integer 4..12 or `null` | `complexity` | Sum of the four upstream scores; `null` without a `complexity` block |
| `models.complexity.risk` | list of risk flags | `complexity --risk` | Flags of the rubric |
| `models.complexity.rationale` | string | `complexity` | For example `score 6 (2+1+1+2), risk public-interface -> low+1` |
| `models.complexity.override_reason` | string or `null` | `complexity --set --reason` | Reason of a human override |
| `models.pin` | mapping or `null` | bolt owner | `tier` and/or `model` (one is required), optional `effort`, optional `stages` (non-empty list of catalogue keys) |
| `executor` | model id | legacy | Read as `models.pin: { model }` when no pin is set and the model is in the profile of the client |

The upstream block `complexity` (`avg_complexity`, `avg_uncertainty`, `max_dependencies`, `testing_scope`, each an
integer in `1..3`) is the input of the rubric.

## 9. Frozen assignment

`memory-bank/bolts/<bolt-id>/models/assignment.json`, written by `freeze`, read by `resolve` and the hook:

| Key | Content |
|-----|---------|
| `schema` | `aidlc-model-assignment/v1` |
| `bolt` | Bolt id; a file of another bolt is an error |
| `created` | ISO 8601 time of the freeze |
| `stages.<key>` | Assignment of the stage (fields below) with `source` `resolved` or `definition` |

Fields of an assignment (also the output of `resolve --json`, keys sorted):

| Field | Content |
|-------|---------|
| `stage`, `client` | Stage key and client |
| `tier`, `model`, `effort` | Resolved tier, model and abstract effort |
| `client_effort` | Client value of the effort or `null` |
| `complexity.level`, `complexity.source` | Bolt level and its source |
| `provenance.tier` | `catalogue`, `project`, `pin`, `personal` |
| `provenance.effort` | the four layers, `personal-tier`, `tier_effort` |
| `provenance.model` | `project`, `pin`, `pin(legacy)`, `personal`, `profile`, `definition` |
| `notes` | `clamped: ...`, `dropped: ...`, `fallback: ...`, `ignored: executor ...` |
| `source` | `resolved`, `definition`, or `frozen` when read from the file |

## 10. Run records

One JSON object per line with the keys in the order of the table, at most 4096 bytes per line (UTF-8, with the line
break), append-only; blank lines are skipped when the file is read:

| Field | Type | Content |
|-------|------|---------|
| `ts` | string | UTC time `YYYY-MM-DDTHH:MM:SSZ` |
| `stage` | stage key | Delegated stage |
| `bolt`, `intent` | string or `null` | Exactly one is set |
| `client` | string or `null` | Client of the assignment |
| `executor` | `orca`, `subagent`, `session` | Executor of the run |
| `tier`, `model` | string or `null` | Assignment of the stage (as `resolve`, frozen entry first); `null` when it could not be resolved (note `unresolved: <message>`) |
| `observed_model` | model id or `null` | Model reported by the executor |
| `effort` | effort or `null` | Abstract effort of the assignment |
| `complexity`, `provenance` | mapping or `null` | As in the assignment |
| `notes` | list of at most 20 strings of at most 200 characters | Assignment notes, `model-mismatch: ...`, `usage: ...`, `observed models: ...`, notes of the caller |
| `outcome` | `completed`, `failed` | Outcome of the run |
| `gate` | `passed`, `failed` or `null` | Result of the gate that followed |
| `failure` | `unknown-model`, `other` or `null` | Only with `outcome: failed` |
| `usage.input_tokens`, `usage.output_tokens` | integer >= 0 or `null` | `null` when not reported |
| `usage.cache_creation_input_tokens`, `usage.cache_read_input_tokens` | integer >= 0, optional | Written only when known |
| `cost_usd` | number >= 0 or `null` | Cost at record time from the price table ([guide, section 8](guide.md#8-run-records-and-the-report)) |

Any other field, any key named `prompt` and any key matching `/(key|token|secret|password|credential|auth)/i` (except
the four usage figures) is rejected with the message `forbidden field <path>: run records hold metadata only`.

## 11. Validation

- Files are read as YAML with the core schema; duplicate keys, unresolved tags and more than 100 alias expansions are
  errors; a syntax error names line and column.
- The keys `__proto__`, `constructor` and `prototype` are rejected at any depth; unknown keys are errors at every level.
- Stage keys under `stages`, `constraints.stages` and `models.pin.stages` must be catalogue keys.
- Every error of a file is reported at once, each with its key path; the file is named by its absolute path, for
  example:

```text
error: <root>/memory-bank/model-selection.yaml: invalid model configuration
  stages.verify.implementer.tier: must be one of: fast, standard, deep
  constraints.stages.verify.security-verifier: stage "verify.security-verifier": min_tier deep is above max_tier standard
```

- Secret-like and prototype keys are checked first: while one is present, the other errors of the file are not listed.
- An invalid file makes every command exit with code `5`; the `Agent` guard denies the call of a role.

## 12. aidlc-models

### 12.1 Invocation

```sh
integrations/specsmd/bin/aidlc-models <command> [options] [--json] [--log-level debug|info|warn|error]
```

`--json` prints one result object on stdout: `{"schema":"aidlc-models-result/v1","command":...,"ok":...,"exit_code":...}`
plus the fields of the command, or `"error":{"code":...,"message":...}` on failure. `resolve --json` is the exception:
on success it prints the assignment itself (section 9) and on failure only the error line on stderr. Messages and
warnings go to stderr with the prefixes `error:` and `warn:`. `-h` or `--help` prints the help of the command.

### 12.2 Exit codes

| Code | Meaning |
|------|---------|
| `0` | Success; `doctor`: every stage resolves |
| `1` | Internal error |
| `2` | Invalid command line (unknown command or option, missing required option) |
| `3` | No possible model for a stage (`resolve`, `freeze`); `doctor`: at least one stage fails |
| `4` | `discover`: the file is written and at least one probe failed |
| `5` | Configuration or input error: invalid file, unknown stage key, bolt or client, invalid option value, refused write |

### 12.3 resolve

```sh
aidlc-models resolve --stage <key> [--bolt <id>] [--client <id>] [--json]
```

| Option | Required | Effect |
|--------|----------|--------|
| `--stage <key>` | yes | Catalogue key; an unknown key lists up to five close matches |
| `--bolt <id>` | no | Applies the level, the pin (or legacy `executor`) and the frozen assignment of the bolt |
| `--client <id>` | no | Client of the catalogue |

Text output, one field per line with the deciding layer:

```text
stage          verify.implementer
client         claude-code
tier           standard (project)
model          sonnet (profile)
effort         medium (tier_effort)
client effort  medium
complexity     medium (defaulted)
source         resolved
```

`resolve --json` adds `provenance` with the deciding layer of `tier`, `model` and `effort` (`catalogue`, `project`, `pin`, `personal`, `profile`, `personal-tier`, `tier_effort`).

Exit codes: `0`, `3`, `5`.

### 12.4 freeze

```sh
aidlc-models freeze --bolt <id> [--force] [--client <id>] [--json]
```

Resolves every stage of the bolt type of `bolt.md` (plus the six `verify.*` roles for
`tdd-verified-construction-bolt`) and writes `models/assignment.json` atomically; nothing is written when a stage fails
(exit `3`, every failing stage listed). An existing file is replaced only with `--force` (exit `5` otherwise). Result
fields: `bolt`, `file`, `stages`. Exit codes: `0`, `3`, `5`.

### 12.5 complexity

```sh
aidlc-models complexity --bolt <id> [--risk <flags>] [--set <level> --reason <text>] [--json]
```

| Option | Effect |
|--------|--------|
| `--risk <flags>` | Comma-separated risk flags; replaces the stored flags (`--risk ""` clears them) |
| `--set <level>` | Stores the level as an override; requires a non-empty `--reason` |
| `--reason <text>` | Reason of the override; only with `--set` |

Writes `models.complexity` and keeps the other keys of `models` (a new block gets `pin: null`). Refused for a bolt with
a frozen assignment. Result fields: `bolt`, `complexity`. Exit codes: `0`, `5`.

### 12.6 doctor

```sh
aidlc-models doctor [--client <id>] [--json]
```

Prints one row per stage and complexity level: stage, level, tier, model, effort, deciding layers
(`tier:<layer> effort:<layer> model:<layer>`) and the flags `fallback`, `clamped` or `failed` with the message, then
the warnings: tiers without usable candidates, missing or stale discovery, legacy `executor` fields of planned and
in-progress bolts, unknown-model launch failures from run records, unreadable run record files. Before discovery the
model column is `-` and no stage is flagged. Result fields: `rows`, `warnings`. Exit codes: `0` (every stage
resolves), `3` (at least one stage fails), `5`.

The effort replacement note (the effort was replaced by the nearest supported effort of the model, or of the client when
the client map decided) is shown in the flags cell of every row that carries one, and in the notes of error rows. The
layer row of `doctor` is computed before a model is chosen, so it uses the client map only and its note says `not
supported by client <id>`. The catalogue coverage check lists a stale orphan exemption (an exempt key that is absent from
the catalogue or that a source now maps) as `stale orphan exemption: <key>`; the shipped exemption list is empty.

### 12.7 discover

```sh
aidlc-models discover --client <id> [--candidates <file>] [--probe] [--personal] [--available <ids>] [--json]
```

| Option | Effect |
|--------|--------|
| `--client <id>` | Required; client of the catalogue |
| `--candidates <file>` | Confirmed candidate file (section 7) |
| `--probe` | Runs the probe command once per candidate (60 s timeout); needs `probe_command` with `{model}` |
| `--personal` | Writes `available_models` and `unavailable_models` of the personal file instead of `clients.<client>` of the project file; needs `--probe` or `--available` |
| `--available <ids>` | Comma-separated models available to the developer; only with `--personal`, not with `--probe` |

Text output: one line per candidate (`<id>  <tiers>  <source>  <probe>`), notes, `wrote <file>` and the failed probes.
Result fields: `client`, `mode` (`project` or `personal`), `file`, `candidates`, `failed`, `notes`. Exit codes: `0`,
`4` (probe failures), `5`.

### 12.8 record

```sh
aidlc-models record (--bolt <id> | --intent <id>) --stage <key> --executor orca|subagent|session \
  --outcome completed|failed [--gate passed|failed] [--failure unknown-model|other] \
  [--input-tokens <n> --output-tokens <n>] [--cache-creation-tokens <n>] [--cache-read-tokens <n>] \
  [--observed-model <id>] [--orca-dispatch <id>] [--note <text>]... [--input <file>] [--client <id>] [--json]
```

| Option | Effect |
|--------|--------|
| `--bolt <id>` or `--intent <id>` | Exactly one; target file `memory-bank/bolts/<id>/model-runs.jsonl` or `memory-bank/intents/<id>/model-runs.jsonl` (the directory must exist) |
| `--stage`, `--executor`, `--outcome` | Required |
| `--gate`, `--failure` | Gate result; failure kind (only with `--outcome failed`) |
| `--input-tokens`, `--output-tokens` | Non-negative integers; win over other usage sources |
| `--cache-creation-tokens`, `--cache-read-tokens` | Non-negative integers; the cache members of `usage`, written only when given or reported by Orca |
| `--observed-model <id>` | Model reported by the executor |
| `--orca-dispatch <id>` | Reads usage (with cache figures) and the observed model from `orca orchestration worker-show --dispatch <id> --json` (20 s timeout); a failure or an output without usage leaves usage `null` with a `usage:` note and does not change the exit code |
| `--note <text>` | Repeatable |
| `--input <file>` | JSON object with the optional fields `usage`, `observed_model`, `notes`, `gate`, `failure`, `outcome`; options win over the file |

The assignment fields come from the same resolution as `resolve`; a stage that cannot be resolved gives `null` fields
and the note `unresolved: <message>`. Text output: `recorded <stage> (<outcome>) in <file>`. Result fields: `file`,
`record`. Exit codes: `0`, `2` (also a negative token count written as a separate argument, `--input-tokens -1`), `5`
(rejected record, nothing appended).

### 12.9 summary

```sh
aidlc-models summary --bolt <id> [--json]
```

Writes the model usage table of the run records into `bolt.md` (section `### Model Usage` between the markers
`<!-- aidlc-models:summary:start -->` and `<!-- aidlc-models:summary:end -->`). One row per stage, executor, tier,
model (observed, else assigned) and effort; Tokens is the sum of input, cache and output tokens of the runs with known
usage (`unknown` when none is known); Cost has four decimals (`unknown` when any run of the row has unknown cost).
Without records the table has the row `no delegations`. Unpaired or repeated markers are removed and one section is
written. The frontmatter and the rest of the body are kept. Text output:
`summary of <n> run(s) written to <file>`. Result fields: `file`, `runs`. Exit codes: `0`, `2`, `5`.

### 12.10 report

```sh
aidlc-models report (--bolt <id> | --intent <id>) [--baseline <tier>] [--client <id>] [--json]
```

| Option | Effect |
|--------|--------|
| `--bolt <id>` | Records of the bolt and its `verification/` signals |
| `--intent <id>` | Records of `memory-bank/intents/<id>/model-runs.jsonl` and of every bolt whose `bolt.md` has `intent: <id>` |
| `--baseline <tier>` | Reprices the tokens of every record with known cost at the first candidate of the tier of the client |

Text output ([guide, section 8](guide.md#8-run-records-and-the-report)): totals (runs, input tokens with cache, output
tokens, cost, records with unknown price), tables by stage, tier and model (runs, input, cache write, cache read,
output, cost), the baseline block (`baseline cost`, `actual cost`, `difference <usd> (<percent>%)`, where percent is
`(actual - baseline) / baseline * 100`), the records with unknown usage, and one quality line per bolt (gate results,
rounds, escalations, confirmed findings, findings by status). Result field: `report`. Exit codes: `0`, `2`, `5` (also
when the client has no candidate for the baseline tier); a baseline model without a price prints
`baseline cost unknown` with exit `0`.

## 13. Hooks

| Hook | Entry in `.claude/settings.json` | Model selection rule |
|------|----------------------------------|----------------------|
| `aidlc-hook pre-tool-use` | `PreToolUse`, matcher `Edit\|Write\|MultiEdit\|NotebookEdit\|Bash\|Agent` | `Agent`: model and effort of `aidlc-*` roles while a verified bolt is active ([guide, 7.3](guide.md#73-without-orca)); `Bash`: refuses `git add` of `memory-bank/model-selection.local.yaml` |
| `aidlc-hook subagent-stop` | `SubagentStop` | On an allowed stop of an `aidlc-*` role, records the usage from `agent_transcript_path` for its `verify.*` stage and the first active bolt (`outcome: failed` when the stop marked the role failed); only messages not counted before (`model-runs.state.json`) are recorded, a stop without new usage records nothing; a capture error goes to stderr and never changes the stop decision |
| `integrations/specsmd/githooks/pre-commit` | repository hook (`aidlc-git hooks install`) | Refuses a commit whose index holds the personal file |

The other hook rules of the verified loop are described in
[Verification configuration, section 6](../verification/configuration.md#6-hooks).

## 14. Related documents

- [Model selection](guide.md)
- [Cost and quality measurement](measurement.md)
- [Verification configuration](../verification/configuration.md)
- [Guard rules and repository hooks](../git/hooks.md)
