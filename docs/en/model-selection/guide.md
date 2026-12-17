# Model selection

[Русский](../../ru/model-selection/guide.md)

## 1. Purpose

Model selection assigns a model and an effort level to every built-in AI-DLC stage and verification role, and applies
the assignment to the worker of a bolt and to its roles. The assignment is computed from abstract tiers and effort levels,
from the complexity level of the bolt and from three configuration layers: the built-in catalogue shipped with the
toolkit, the project rules committed in `memory-bank/`, and the personal settings of a developer in a git-ignored
file. Concrete models are not part of the toolkit: they are discovered per client when AI-DLC is initialized. Every
delegation is recorded with its usage, so that cost and quality can be compared with a baseline.

This guide explains the concepts, the layers and their precedence, the complexity rubric, model discovery, backend
selection with and without Orca, run records and troubleshooting. Every key of the configuration files and every option and exit
code of the `aidlc-models` command are listed in [Configuration reference](configuration.md); the procedure that checks
the cost and quality goals is described in [Cost and quality measurement](measurement.md). The verified construction
loop whose roles are assigned here is described in [Verified construction loop](../verification/loop.md).

## 2. Components

| Component | Location | Role |
|-----------|----------|------|
| Built-in catalogue | `.specsmd/aidlc/model-catalog.yaml` | Stage keys with the default tier and effort, and the capability descriptors of the supported clients; holds no model id; overlay file of the vendored flow |
| Project rules | `memory-bank/model-selection.yaml` | Committed: discovered client profiles, stage overrides, constraints, unavailable-model policy, discovery age, price table |
| Personal settings | `memory-bank/model-selection.local.yaml` | Git-ignored: client, executor choice, model availability, personal overrides |
| Command | `integrations/specsmd/bin/aidlc-models` | `resolve`, `freeze`, `complexity`, `doctor`, `discover`, `record`, `summary`, `report` |
| Hook command | `integrations/specsmd/bin/aidlc-hook` | `pre-tool-use`: model guard of the `Agent` tool for `aidlc-*` roles, refusal of `git add` of the personal file; `subagent-stop`: usage capture of `aidlc-*` roles |
| Repository hook | `integrations/specsmd/githooks/pre-commit` | Refuses a commit whose index holds the personal file |
| Role definitions | `.claude/agents/aidlc-*.md` | The `model:` frontmatter value is the fallback of a `verify.*` role before discovery |
| Bolt files | `memory-bank/bolts/<bolt-id>/` | `bolt.md` (`models` block: complexity level, pin), `models/assignment.json` (frozen assignment), `model-runs.jsonl` (run records), `model-runs.state.json` (git-ignored: transcript messages already counted by the usage capture) |
| Schemas | `integrations/specsmd/src/schema/` | `models-project.schema.json`, `models-local.schema.json`, `model-run.schema.json` |
| AI-DLC wiring | `third_party/specsmd/patches/model-selection.patch`, overlays `.specsmd/aidlc/skills/master/model-setup.md` and `tdd-verified-construction-bolt.md` | Complexity step of bolt planning, freeze, delegation and run records at bolt start, role models of the verified bolt type, model discovery at project initialization, model recommendation on activation |
| Hook wiring | `.claude/settings.json` | The `PreToolUse` entry of `aidlc-hook` matches `Edit\|Write\|MultiEdit\|NotebookEdit\|Bash\|Agent` |
| Sources | `integrations/specsmd/src/models/` | `config`, `catalog`, `complexity`, `resolve`, `cli`, `discover`, `runs`, `report` |

The flow of one bolt:

```text
project init / model-setup -> aidlc-models discover            (clients.<client> in the project rules)
bolt planning              -> aidlc-models complexity          (models.complexity in bolt.md)
bolt start                 -> aidlc-models freeze              (models/assignment.json)
bolt run                   -> aidlc-run start                  (backend: orca | subagent | session)
                              the worker runs on the model of construction.worker
                              aidlc-models record / aidlc-hook subagent-stop   (model-runs.jsonl)
bolt completion            -> aidlc-models summary             (model usage table in bolt.md)
any time                   -> aidlc-models report, aidlc-models doctor
```

`aidlc-models` is compiled TypeScript. `npm ci` at the repository root builds `integrations/specsmd/dist/`; without it
the launcher prints `run "npm ci" at the repository root` and exits with code `5`. The command looks for
`.specsmd/aidlc/model-catalog.yaml` in the working directory and its parents and uses the first directory that has it
as the project root.

## 3. Concepts

### 3.1 Tiers, effort and complexity

| Scale | Values, low to high | Meaning |
|-------|---------------------|---------|
| Tier | `fast`, `standard`, `deep` | Abstract capability class of a model; a client profile maps each tier to an ordered list of candidate models |
| Effort | `low`, `medium`, `high`, `max` | Abstract reasoning effort; a client profile maps each level to the effort value of the client |
| Complexity | `low`, `medium`, `high` | Level of a bolt computed by the rubric (section 5); selects the column of a stage mapping |

Values are exact lower-case words; any other value is a configuration error.

The effort is chosen by the complexity of the bolt in the same way as the tier: ordinary stages default to `medium`
at the complexity levels `low` and `medium` and to `high` at `high`; a stage that needs more by nature (security
review, refuting, spike exploration, requirements) declares `high` itself. The map `effort_by_complexity` of the
catalogue is `{ low: medium, medium: medium, high: high }`; `tier_effort` applies only when no map is set. The
resolution reports where the effort came from (section 4.2).

### 3.2 Client profiles

A client is the program that runs the model (`claude-code`, `codex`, other clients reachable through Orca). Its profile
has two parts:

- The capability descriptor in the built-in catalogue: the executor kinds the client supports (`subagent`, `orca`),
  the client id of Orca workers (`orca_agent`), the kind of model value the native delegation accepts
  (`native_model_kind: alias` accepts lower-case aliases only), an optional list command and a probe command template.
  The descriptor never holds model ids or effort values.
- The model data in the project rules, written by model discovery (section 6): for each tier an ordered list of
  candidate models or `unsupported: true`, the effort map from abstract effort to the client value, and the provenance
  of every discovered model (`source`, `probe`, supported effort levels).

The personal settings may replace the candidate list of a tier for one client (`clients.<client>.tiers.<tier>`), for
example to put a model that the developer can use first. The effective profile is the descriptor, the tiers of the
project profile replaced tier by tier by the personal lists, and the effort map of the project profile. A level that the
effort map does not contain resolves to client effort `null`; the launch then omits the effort argument.

### 3.3 Stage keys and the built-in catalogue

A stage key is `<phase>.<stage>` or `<phase>.<scope>.<stage>` in lower-case kebab segments. The catalogue covers the
built-in AI-DLC stages only: master routing, inception skills, the stages of each construction bolt type, the six
verification roles and operations. A catalogue entry is a fixed tier or a mapping `by_complexity` from the bolt level
to a tier; effort defaults to `effort_by_complexity` of the catalogue for the bolt level unless the
entry sets it. An interactive stage runs in the main session and only prints a recommendation (section 7.4).

| Stage key | Tier (low / medium / high) | Effort | Interactive | Source of the key |
|-----------|----------------------------|--------|-------------|-------------------|
| `master.route` | `fast` | `low` | yes | skill `master/route-request` |
| `inception.requirements` | `deep` | `high` | yes | skill `inception/requirements` |
| `inception.context` | `standard` | `medium` | no | skill `inception/context` |
| `inception.units` | `standard` | `high` | no | skill `inception/units` |
| `inception.stories` | `standard` | `medium` | no | skill `inception/story-create` |
| `inception.bolt-plan` | `standard` | `high` | no | skill `inception/bolt-plan` |
| `inception.review` | `standard` | `medium` | yes | skill `inception/review` |
| `construction.worker` | `standard` | `medium` | no | whole-bolt worker started by `aidlc-run start` |
| `construction.simple.plan` | `standard` / `standard` / `deep` | map | no | `simple-construction-bolt`, Plan |
| `construction.simple.implement` | `fast` / `standard` / `deep` | map | no | `simple-construction-bolt`, Implement |
| `construction.simple.test` | `fast` / `standard` / `standard` | map | no | `simple-construction-bolt`, Test |
| `construction.ddd.domain-model` | `standard` / `deep` / `deep` | map | no | `ddd-construction-bolt`, Domain Model |
| `construction.ddd.technical-design` | `standard` / `deep` / `deep` | map | no | `ddd-construction-bolt`, Technical Design |
| `construction.ddd.adr` | `standard` / `deep` / `deep` | map | no | `ddd-construction-bolt`, ADR Analysis |
| `construction.ddd.implement` | `fast` / `standard` / `deep` | map | no | `ddd-construction-bolt`, Implement |
| `construction.ddd.test` | `fast` / `standard` / `standard` | map | no | `ddd-construction-bolt`, Test |
| `construction.spike.explore` | `deep` | `high` | no | `spike-bolt`, explore |
| `construction.spike.document` | `standard` | `medium` | no | `spike-bolt`, document |
| `construction.tdd.plan` | `standard` / `standard` / `deep` | map | no | `tdd-verified-construction-bolt`, Plan |
| `construction.tdd.report` | `fast` | `low` | no | `tdd-verified-construction-bolt`, Report |
| `verify.test-author` | `standard` / `deep` / `deep` | map | no | role `aidlc-test-author`, stage Test |
| `verify.implementer` | `fast` / `standard` / `deep` | map | no | role `aidlc-implementer`, stage Implement |
| `verify.security-verifier` | `deep` | `high` | no | role `aidlc-security-verifier` |
| `verify.functional-verifier` | `standard` / `deep` / `deep` | map | no | role `aidlc-functional-verifier`, stage Verify |
| `verify.edge-case-auditor` | `standard` / `deep` / `deep` | map | no | role `aidlc-edge-case-auditor` |
| `verify.finding-refuter` | `deep` | `high` | no | role `aidlc-finding-refuter` |
| `operations.build` | `fast` | `low` | no | skill `operations/build` |
| `operations.deploy` | `standard` | `medium` | yes | skill `operations/deploy` |
| `operations.verify` | `standard` | `medium` | no | skill `operations/verify` |
| `operations.monitor` | `fast` | `low` | no | skill `operations/monitor` |

"map" in the effort column means the effort of `effort_by_complexity` for the bolt level. A test of the toolkit scans the
bolt type definitions, the skills and the role definitions and fails when a stage, skill or role has no catalogue key
or a key has no source. Project and personal rules may set only these keys; any other key under `stages` is an error.

With discovered profiles that map `deep` to the model of the current role definitions with `model: opus` and
`standard` to the model of `aidlc-implementer` (`model: sonnet`), the six `verify.*` roles resolve at complexity
`medium` to the same models as their definition frontmatter.

### 3.4 Executors and the bolt worker

| Executor | Where the bolt runs | Chosen when |
|----------|---------------------|-------------|
| `orca` | An Orca worker started with the resolved client, model and effort of `construction.worker`, in the worktree of the bolt | `aidlc-run start` selects it by the decision table of [Parallel bolt execution](../execution/guide.md), section 3.3 |
| `subagent` | A native delegated run of the current client, for `claude-code` an `Agent` tool call with the resolved `model` and `effort` | Selected by the same table; the client supports `subagent` and accepts the model value natively |
| `session` | The main session | Only by `--backend session` or an explicit setting `session`; also the executor of interactive stages |

The bolt is the unit given to a worker. The stages of a bolt run inside the worker, so `construction.worker` is the only
stage whose model and effort are applied to a whole bolt: the standard tier (`sonnet`) with effort `medium` for every
complexity, because the worker only drives the methodology steps and records state. The roles that the worker spawns
(`verify.*`) keep their own resolution. A running session cannot change its own model, so for `session` stages the
resolution is a recommendation. The tier is never raised after a failed attempt: a failure is recorded and reported,
and the bolt owner decides.

## 4. Layers and precedence

### 4.1 Files

| Layer | File | Committed | May set |
|-------|------|-----------|---------|
| Built-in | `.specsmd/aidlc/model-catalog.yaml` | yes (overlay of the vendored flow) | stage tier, `by_complexity`, effort, interactive flag; `tier_effort`; client descriptors |
| Project | `memory-bank/model-selection.yaml` | yes | default client, `on_unavailable`, discovery age, client profiles, stage rules with an explicit model, constraints, prices |
| Bolt | `memory-bank/bolts/<bolt-id>/bolt.md`, key `models.pin` (or the legacy `executor`) | yes | tier or model, effort, the stages the pin applies to |
| Personal | `memory-bank/model-selection.local.yaml` | no (git-ignored) | client, executor choice, available and unavailable models, per-client tier lists, per-tier effort, stage rules with an explicit model |

A missing project or personal file is an empty layer. The personal file rejects the project-only keys `constraints`,
`prices`, `on_unavailable` and `default_client`, and every key whose name matches `key`, `token`, `secret` or
`password` (any case, any depth); credentials of providers stay in the client configuration. The file is listed in
`.gitignore`; the Bash guard of `aidlc-hook` refuses a `git add` that would stage it, and the repository `pre-commit`
hook refuses a commit whose index holds it.

### 4.2 Merge per field

For one stage at one complexity level, the layers are read from the lowest to the highest precedence:

```text
catalogue  <  project  <  bolt pin  <  personal
```

Each field takes the value of the last layer that sets it, and the layer is recorded as its provenance:

- `tier`: the layer's own `tier`, else its `by_complexity` value for the bolt level. A project or personal rule may not
  set both.
- `model`: an explicit model of the project rule, the bolt pin or the personal rule. The catalogue never names a
  model. Without an explicit model the model comes from the client profile (provenance `profile`).
- `effort`: the last layer that sets effort for the stage (`stages.<key>.effort` of a layer, or the effort declared by
  the catalogue entry); else the personal effort of the resolved tier (`tiers.<tier>.effort` of the personal file,
  provenance `personal-tier`); else `effort_by_complexity[level]` of the project rules (provenance `project`); else
  `effort_by_complexity[level]` of the catalogue (provenance `catalogue`); else `tier_effort` of the catalogue
  (provenance `tier_effort`). The project map may hold any subset of `low`, `medium`, `high`. The effort is chosen
  after the final tier is known, so a fallback to another tier also changes a `tier_effort` default. `resolve` prints
  the provenance of the tier, the model and the effort (`resolve --json`: `provenance`).
  Support for the effort is decided per model: when the resolved model has a non-empty `effort` list in the project
  layer (`clients.<client>.models.<id>.effort`), only that list decides which efforts the model accepts; an empty list
  is no list, and the client-wide effort map decides. An effort outside the supported efforts is replaced by the nearest
  supported effort (equal distance takes the higher one unless the project sets `on_unavailable: nearest-lower`) and a
  note names the model, or the client when the client map decided. The client map still supplies `client_effort` for the
  chosen effort, so `client_effort` is `null` when the replacement effort has no entry in the map. The rule is one shared
  function for both lists. The personal layer carries no per-model lists.

A bolt pin without `stages` applies to every stage; with `stages` it applies only to the listed keys. The bolt level
comes from `models.complexity.level` of `bolt.md`; without it the level is `medium` with source `defaulted`.

### 4.3 Constraints

Constraints are project rules applied after the merge; personal settings cannot bypass them:

- `constraints.stages.<key>.min_tier` and `max_tier` clamp the merged tier into the bounds (defaults `fast` and
  `deep`). The assignment keeps the provenance of the layer that set the tier and adds the note
  `clamped: <from> -> <to> (min_tier|max_tier)`.
- `constraints.forbidden_models` and `constraints.allowed_models` (`null` allows every model) remove models from the
  candidate lists and drop an explicit model with the note `dropped: <model> (forbidden_models|allowed_models)`.
- An explicit model that the effective profile lists only in tiers outside the bounds of the stage is dropped with the
  note `dropped: <model> (min_tier|max_tier)`; the model is then chosen from the profile.

### 4.4 Unavailable models

A candidate is unavailable to the person when it is in the personal `unavailable_models` list or outside a non-null
personal `available_models` list. An explicit model that is unavailable is dropped with the note
`dropped: <model> (unavailable_models|available_models)`.

The model is the first usable candidate of the resolved tier in the order of the effective profile. When the tier has
none, the project policy `on_unavailable` decides:

| Policy | Behavior |
|--------|----------|
| `nearest-higher` (default) | Try the next higher tiers up to `max_tier` of the stage |
| `nearest-lower` | Try the next lower tiers down to `min_tier` of the stage |
| `fail` | Try no other tier |

A fallback adds the note `fallback: <from-tier> -> <to-tier>`. When no tier yields a model, the command exits with
code `3` and the message `stage <key>: no available model for tier <tier> (unavailable: <models>)`. This is a selection
fallback at resolution time; it is never an escalation after a failed attempt.

### 4.5 Client

The client is the `--client` option, else the personal `client`, else the project `default_client`, else the first
client of the catalogue (`claude-code`). A client that the catalogue does not define is a configuration error.

### 4.6 Frozen assignment

`aidlc-models freeze --bolt <id>` resolves every stage of the bolt type (and the six `verify.*` roles for
`tdd-verified-construction-bolt`) and writes `memory-bank/bolts/<id>/models/assignment.json`. It writes nothing when
any stage fails. From then on `resolve --bolt <id>` returns the frozen entry of a stage with `source: frozen`, so edits
of the rules or of the personal settings do not change a bolt in progress; stages outside the bolt type still resolve
from the layers. An existing file is replaced only with `--force`, and `complexity` refuses to change the level of a
frozen bolt.

### 4.7 Bolt pin and the legacy `executor` field

`models.pin` in `bolt.md` overrides the project rules for one bolt:

```yaml
models:
  complexity:
    level: medium
    source: rubric
    score: 8
    risk: [public-interface]
    rationale: "score 8 (2+2+2+2), risk public-interface -> medium+1"
    override_reason: null
  pin: { tier: deep, effort: high, stages: [construction.ddd.technical-design] }
```

A pin sets `tier` or `model` (or both), optionally `effort` and `stages`. Older bolts may carry the informal field
`executor: <model>`. Reading rule: when `models.pin` is absent and the value is a model of the effective profile of the
client, it is read as `models.pin: { model: <model> }` for every stage and the model provenance is `pin(legacy)`;
another value is ignored with the note `ignored: executor <value> (not a model of client <client>)`; when both fields
exist, `models.pin` wins and a warning is printed. `bolt.md` is never rewritten by this rule. `doctor` warns about every
planned or in-progress bolt that still carries the field.

### 4.8 Resolution before discovery

A client counts as discovered when at least one tier of its effective profile has candidates. Before that:

- `verify.*` roles resolve to the `model:` value of their role definition `.claude/agents/aidlc-<role>.md` (model
  provenance and assignment source `definition`); tier and effort still come from the layers. Behavior before
  discovery is therefore the same as with the fixed frontmatter.
- Every other stage fails with exit code `3`:
  `stage <key>: no discovered models for client <client>; run model discovery (model-setup)`.

### 4.9 One model for every tier

A developer who can use only one model lists it as the only candidate of each tier in the personal file; the project
rules stay unchanged. The example is in [Configuration reference](configuration.md), section 6. The tiers and efforts
are still resolved, only the model is the same, and the hook still enforces the assignment of the verification roles.

## 5. Complexity rubric

The level of a bolt is computed from the upstream `complexity` block of `bolt.md` (four integers in `1..3`) and the
risk flags `security`, `data-migration` and `public-interface`:

```text
score = avg_complexity + avg_uncertainty + max_dependencies + testing_scope        # 4..12
base  = low if score <= 6; medium if score <= 9; high otherwise
level = base raised by one step with one risk flag (at most high); high with two or more flags
no complexity block -> level medium, source defaulted
```

| Example | Inputs | Level |
|---------|--------|-------|
| `verification-gates-ledger` | 3+1+1+2 = 7, no flag | `medium` |
| `verification-gates-review-fixes` | 3+2+3+3 = 11, no flag | `high` |
| A bolt with 2+1+1+2 = 6 | flag `public-interface` | `medium` (`low+1`) |
| The same bolt | flags `public-interface`, `security` | `high` |

`aidlc-models complexity --bolt <id>` writes the result into `models.complexity` of `bolt.md`: `level`, `source`
(`rubric`, `override` or `defaulted`), `score`, `risk`, `rationale` and `override_reason`. `--risk <flags>` replaces
the stored flags; without it the stored flags are used again. `--set <level> --reason <text>` stores a human override
with its reason (source `override`). A later run without `--set` recomputes the rubric level and replaces the
override. The level of a bolt with a frozen assignment is not changed. The level and its source appear in every
assignment and run record.

## 6. Model discovery

The toolkit contains no model id: a test scans `integrations/specsmd/src/**` and the catalogue for the ids of the test
fixtures. The models of a client are discovered when AI-DLC is initialized and again when they change.

Candidates come from:

1. the list command of the client profile (`list_command`, run as an argument array with a 20 s timeout; output is a
   JSON array or one id per line), when the profile defines one; the shipped profiles of `claude-code` and `codex`
   define none;
2. a candidate file (`aidlc-models-candidates/v1`) that the initialization step compiles from the current official
   model documentation of the client and that the developer confirms: id, tier or tiers, supported effort levels,
   documentation URL, source `docs` or `manual`, and an optional effort map of the client;
3. in personal mode without both sources, the candidates of the project profile of the client.

When both a list command and a file exist, the listed ids form the set and the file adds tiers, effort levels and
URLs; the notes `not listed: <id>`, `untiered: <id>` and `duplicate: <id>` report differences. Every id must match
`^[A-Za-z0-9._:/@-]+$`.

```sh
aidlc-models discover --client claude-code --candidates candidates-claude-code.yaml
aidlc-models discover --client claude-code --candidates candidates-claude-code.yaml --probe
aidlc-models discover --client claude-code --personal --probe
aidlc-models discover --client claude-code --personal --available sonnet,haiku
```

- Project mode writes `clients.<client>` of `memory-bank/model-selection.yaml`: `discovered_at`, the candidate list of
  every tier (`unsupported: true` for a tier without candidates), the effort map, and the provenance of every model
  (`source`, `probe`, `effort`). Other keys and comments of the file are kept.
- `--probe` runs the probe command of the profile once per candidate, with `{model}` replaced by the id and a 60 s
  timeout. The output is discarded; only `ok` or `failed:<exit code or reason>` is recorded. A failed probe makes the
  command exit with code `4` after the file is written; in project mode the model stays in its tier lists with the
  recorded result, and the maintainer removes it or the personal availability excludes it. Probing is never run without
  the option.
- Personal mode (`--personal` with `--probe` or with an explicit `--available` list) writes `available_models` and
  `unavailable_models` of the personal file; ids of other clients already in the lists are kept. `available_models`
  is one list for all clients, so run it for every client in use.

`doctor` warns when discovery has not been run for the client, when `discovered_at` is older than
`discovery.max_age_days` (default 30), invalid or in the future, and when a run record reports a launch that failed
with an unknown model after the last discovery.

AI-DLC runs discovery in the project initialization step "Model discovery" and in the re-runnable skill `model-setup`
of the master flow: the step asks which clients the team uses, compiles the candidate file from the official
documentation of each client, shows the proposed tiers and effort levels for confirmation, offers the probe and calls
`discover`, then `doctor`. On an offline machine the developer writes the candidate file by hand. A skipped step
leaves model selection off until `model-setup` runs. When the project rules exist and the personal file is missing, the
master flow offers personal discovery (`discover --personal --probe` for each client in use) once; declining it writes a
personal file with the single line `schema: aidlc-models-local/v1`, so the offer is not repeated.

## 7. Backend selection with and without Orca

### 7.1 Backend selection

The backend of a bolt is selected by `aidlc-run start <bolt-id>`, not by `aidlc-models`. The command `aidlc-models
delegate` that selected an executor for each stage is removed: the bolt is the unit given to a worker, the stages run
inside the worker, and one probe, one selection function and one launch builder serve every start. The order of the
rows, the settings (`--backend`, `execution.backend` of the intent, `executor` of the personal file, `backend` of
`memory-bank/execution.yaml`) and the rule recorded for each run are described in
[Parallel bolt execution](../execution/guide.md), section 3.3. The personal `executor` (`orca` or `subagent`, `auto`
leaves the choice to the table) acts as the personal override of that table and is reported as the rule
`personal-override`.

An interactive stage, or a stage whose resolved model equals the model of the session, runs in the main session; the
skills print the recommendation `run stage <key> in the main session on model <model> (effort <effort>)`.

### 7.2 With Orca

With the backend `orca` the worker is an Orca worker in the worktree of the bolt, started with the client, the model
and the effort of the frozen entry `construction.worker`. Orca is reachable when `status --json` of the resolved Orca
binary reports a reachable runtime and the caller is not an Orca worker itself. A forced `orca` with Orca unreachable
is refused with exit `3`. A client that has no native delegation (for example `codex`) or a model value that the native
delegation does not accept (a full provider model id where only aliases are accepted) can run only through Orca.

### 7.3 Without Orca

With the backend `subagent` the coordinator session spawns the native delegated run with the resolved model and effort
of `construction.worker`; the run uses the worktree of the bolt and the agent type `aidlc-bolt-worker`.

For the verification roles the model is enforced by the `pre-tool-use` hook on the `Agent` tool of `claude-code`
(hook matcher `Agent` in `.claude/settings.json`). For a call with `subagent_type` `aidlc-<role>` while a verified bolt
is active (its `verification/state.json` is not final), the hook resolves `verify.<role>` for every active bolt and:

| Situation | Hook decision |
|-----------|---------------|
| `model` and `effort` of the call equal the assignment | allow |
| `model` or `effort` missing | allow with `updatedInput` that fills the assigned values |
| `model` or `effort` differs from the assignment | deny: `<type> must run on model <model> (bolt <id>, stage <key>); got <value>` |
| The assigned model is not accepted natively | deny: `... which a native subagent cannot use; run the stage in an Orca worker` |
| Active bolts resolve the role to different models | deny naming both assignments |
| The assignment cannot be resolved or the hook fails | deny |

Calls of other types, and calls while no verified bolt is active, are allowed unchanged.

### 7.4 Session stages

Interactive stages (`master.route`, `inception.requirements`, `inception.review`, `operations.deploy`) and stages
whose model equals the session model run in the main session. On activation, when the project rules exist, the master
flow resolves `master.route`, the inception flow `inception.requirements` (and `inception.review` for the review
skill) and the operations flow `operations.deploy`, and print one line when the resolved model differs from the
session model:

```text
Recommended model for inception.requirements: opus (effort high); this session runs on sonnet.
```

When the session model is unknown, the line has no comparison; a failed resolution prints
`Model recommendation unavailable: <first line of the message>` and the work continues. Switching the session model is
a manual action of the developer.

### 7.5 AI-DLC wiring

The patch `model-selection` and the overlays connect the commands to the AI-DLC flow. Model selection is set up when
`memory-bank/model-selection.yaml` exists; without it the skills skip the freeze, the delegation, the run records and
the recommendations, run every stage in the session as before and print
`Model selection is not set up; run the model-setup skill of the master agent to enable it.`

- Bolt planning (`inception/bolt-plan` step 8): sets the risk flags of each bolt from its stories (`security`: changes
  of authentication, authorization, secrets handling or input validation at a trust boundary; `data-migration`:
  changes of stored data or its schema in place; `public-interface`: changes of a public API, a command line, a file
  format or another interface used outside the unit), runs `aidlc-models complexity --bolt <id> [--risk <flags>]` and
  shows `level <level>` in the bolt summary. When the command fails, `models.complexity` stays unset and the level
  resolves as `medium` (`defaulted`). `construction/bolt-replan` runs the same step for appended and split bolts; a
  started bolt keeps its frozen assignment. The bolt template carries the `models` block.
- Checkpoint 3 (`inception/review`): lists the level and rationale of each bolt and offers option 3, an override of a
  level with a reason (`complexity --set <level> --reason <text>`).
- Bolt start (`construction/bolt-start`): step 6 runs `aidlc-models freeze --bolt <id>` before stage 1 (a resumed bolt
  keeps its file). Step 7 runs `aidlc-run start <bolt-id>`, which selects the backend, launches the worker on the
  model of `construction.worker` and prints the backend and the rule; after the run `aidlc-run finish` appends the
  record (`executor` is the backend, with the note `backend-rule:<rule>`). The stages of a bolt run inside the
  worker; the checkpoints are raised to the coordinator as questions. A non-zero exit of `freeze` or `start` stops the
  bolt with the message; no stage runs on another model without the developer. Step 10 runs `aidlc-models summary
  --bolt <id>` before `bolt-complete.cjs`, so the completion commit holds the model usage table.
- `tdd-verified-construction-bolt` (section "Role Models"): before each spawn the session runs
  `resolve --stage verify.<role> --bolt <id> --json` and passes `model` and, when `client_effort` is not null,
  `effort`; the `Agent` guard of section 7.3 enforces it. Roles run as native delegated runs of the worker; Orca role runs
  are recorded with `record --executor orca --orca-dispatch <id>`. Native role runs are recorded by
  `aidlc-hook subagent-stop`. The
  `model:` frontmatter of the role definitions stays as the fallback before discovery.
- Project initialization (`master/project-init` step 8) and the skill `master/model-setup`: the discovery step of
  section 6. The master flow lists `model-setup` among its skills.

## 8. Run records and the report

Every delegation appends one JSON line to `memory-bank/bolts/<bolt-id>/model-runs.jsonl` (stages outside a bolt:
`memory-bank/intents/<intent-id>/model-runs.jsonl`), schema `aidlc-model-run/v1`. The record of the implement stage of
the example in section 9, written by `aidlc-models record` with the token counts the executor reported:

```json
{"ts":"2026-10-15T22:50:25Z","stage":"construction.simple.implement","bolt":"indexer-core-chunking-87d7fac1","intent":null,"client":"claude-code","executor":"subagent","tier":"standard","model":"sonnet","observed_model":"sonnet","effort":"medium","complexity":{"level":"low","source":"rubric"},"provenance":{"tier":"catalogue","effort":"tier_effort","model":"profile"},"notes":["fallback: fast -> standard"],"outcome":"completed","gate":null,"failure":null,"usage":{"input_tokens":182340,"output_tokens":12410},"cost_usd":0.7331700000000001}
```

- The record holds the assignment (client, tier, model, effort, complexity, provenance, notes; the same resolution as
  `resolve`, frozen entry first), the executor, the observed model, the outcome (`completed` or `failed`), the gate
  result, the failure kind (`unknown-model` or `other`) and the usage. `usage` has `input_tokens` and `output_tokens`
  and, when known, `cache_creation_input_tokens` and `cache_read_input_tokens`. A figure that the executor does not
  report is `null` or absent, never estimated; the cost is `null` when a figure or the price is unknown. When the stage
  cannot be resolved, the assignment fields are `null` and the note `unresolved: <message>` is added.
- A record never holds prompt content or credentials: any field outside the schema, any key named `prompt` and any
  secret-like key is rejected (exit code `5`, nothing appended). A line is at most 4096 bytes; the file is append-only.
- Writers: `aidlc-models record`, called by the orchestrating session after each executor run (`bolt-start` step 7),
  and `aidlc-hook subagent-stop`. For an Orca worker `record --orca-dispatch <id>` reads the usage from
  `orca orchestration worker-show`; when the output has no usage, the usage stays `null` with a `usage:` note. The hook
  records every allowed stop of an `aidlc-*` role for its `verify.*` stage and the first active bolt: it sums
  `message.usage` of the role transcript (reply messages of the model, deduplicated by `message.id`), takes the model of the
  last counted message as the observed model and keeps the counted messages in `model-runs.state.json`, so a later
  stop of the same transcript records only new messages and every run is counted once.
- When the observed model does not match the assigned one, the record gets the note
  `model-mismatch: assigned <a>, observed <o>`. An alias matches an observed provider id that contains it as a
  `-`-separated segment (`sonnet` matches `claude-sonnet-5-5`).
- `aidlc-models summary --bolt <id>` writes the table `Stage | Executor | Tier | Model | Effort | Runs | Tokens | Cost`
  under `### Model Usage` of `bolt.md` between the markers `<!-- aidlc-models:summary:start -->` and
  `<!-- aidlc-models:summary:end -->`; a second run replaces the table. For the example:

```text
### Model Usage

<!-- aidlc-models:summary:start -->
| Stage | Executor | Tier | Model | Effort | Runs | Tokens | Cost |
| --- | --- | --- | --- | --- | --- | --- | --- |
| construction.simple.implement | subagent | standard | sonnet | medium | 1 | 194750 | 0.7332 |
| construction.simple.test | subagent | standard | sonnet | medium | 1 | unknown | unknown |
<!-- aidlc-models:summary:end -->
```

- `aidlc-models report --bolt <id>` or `--intent <id>` prints totals, cost per stage, tier and model, the records
  with unknown usage (excluded from totals), and the quality signals of each bolt from `verification/` (gate results,
  rounds, escalations, confirmed findings). `--baseline <tier>` reprices the recorded tokens at the first candidate
  model of the tier and prints the baseline cost, the actual cost and the difference in USD and percent:

```text
$ aidlc-models report --bolt indexer-core-chunking-87d7fac1 --baseline deep
totals: runs 1 | input 182340 | output 12410 | cost 0.7332 | price unknown 0

by stage
  construction.simple.implement | runs 1 | input 182340 | cache write 0 | cache read 0 | output 12410 | cost 0.7332

by tier
  standard | runs 1 | input 182340 | cache write 0 | cache read 0 | output 12410 | cost 0.7332

by model
  sonnet | runs 1 | input 182340 | cache write 0 | cache read 0 | output 12410 | cost 0.7332

baseline: tier deep, model opus
  baseline cost 3.6658
  actual cost 0.7332
  difference -2.9327 (-80.00%)

usage unknown (1), excluded from totals
  2026-10-15T22:50:25Z construction.simple.test subagent

quality
  indexer-core-chunking-87d7fac1: no verification data
```

Prices are USD per one million tokens in `prices` of the project rules. The cost of a run is
`input / 1e6 * in + cache_creation / 1e6 * in * 1.25 + cache_read / 1e6 * in * 0.1 + output / 1e6 * out`, where `in`
and `out` are the prices of the observed model; without an observed model, or when the observed model has no price and
matches the assigned one, the prices of the assigned model; unknown cache figures count `0`. Summaries and reports compute the cost from the tokens and the current
price table, so a report is reproducible from the records and the prices.

## 9. Example

A project uses `claude-code`. The maintainer confirms the candidate file prepared from the client documentation and
runs discovery:

```sh
$ aidlc-models discover --client claude-code --candidates candidates-claude-code.yaml
opus  deep  docs  skipped
sonnet  standard,deep  docs  skipped
haiku  fast  manual  skipped
wrote memory-bank/model-selection.yaml
```

The project rules then hold the profile and the rules of the team (the profile part is written by `discover`):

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
      opus: { source: docs, probe: skipped, effort: [low, medium, high, max] }
      sonnet: { source: docs, probe: skipped, effort: [low, medium, high, max] }
      haiku: { source: manual, probe: skipped, effort: [low, medium, high] }
stages:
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

A developer without access to `haiku` writes the personal settings:

```yaml
schema: aidlc-models-local/v1
client: claude-code
executor: auto
unavailable_models: [haiku]
```

The bolt `indexer-core-chunking-87d7fac1` has the upstream scores 2+1+1+2. Planning stores the level, bolt start
freezes the assignment, and the implement stage falls back from `fast` to `standard` for this developer:

```sh
$ aidlc-models complexity --bolt indexer-core-chunking-87d7fac1
bolt indexer-core-chunking-87d7fac1: complexity low (rubric); score 6 (2+1+1+2) -> low
$ aidlc-models freeze --bolt indexer-core-chunking-87d7fac1
froze bolt indexer-core-chunking-87d7fac1: memory-bank/bolts/indexer-core-chunking-87d7fac1/models/assignment.json (3 stages)
$ aidlc-models resolve --stage construction.simple.implement --bolt indexer-core-chunking-87d7fac1
stage          construction.simple.implement
client         claude-code
tier           standard (catalogue)
model          sonnet (profile)
effort         medium (tier_effort)
client effort  medium
complexity     low (rubric)
source         frozen
note           fallback: fast -> standard
```

`aidlc-run start` then selects the backend (section 7), the worker runs on `construction.worker`, the run is recorded,
and at completion `summary` writes the usage table into `bolt.md`.

## 10. Troubleshooting

| Message | Cause | Action |
|---------|-------|--------|
| `Model selection is not set up; run the model-setup skill of the master agent to enable it.` | `memory-bank/model-selection.yaml` does not exist; stages run in the session | Run the `model-setup` skill |
| `stage <key>: no discovered models for client <client>; run model discovery (model-setup)` | The project profile of the client has no candidates | Run the `model-setup` skill or `aidlc-models discover` |
| `stage <key>: no available model for tier <tier> (unavailable: ...)` | Every candidate of the tier and of the tiers the policy may try is forbidden, not allowed or unavailable | Check `unavailable_models` and `available_models`, the project lists, `on_unavailable` and the tier bounds of the stage; `doctor` shows every affected stage |
| `unknown stage key "<key>"; close matches: ...` | A stage key that the catalogue does not define (command option or a key under `stages`) | Use one of the listed keys |
| `client "<client>" is not defined in the catalogue` | `--client`, personal `client` or `default_client` names an unknown client | Use `claude-code`, `codex` or a client added to the catalogue |
| `<file>: invalid model configuration` followed by `<path>: <message>` | Schema error of a configuration file, with the key path and the allowed values | Fix the named keys; a YAML syntax error also prints line and column |
| `allowed only in memory-bank/model-selection.yaml, not in the personal file` | A project-only key in the personal file | Move the key to the project rules or remove it |
| `secret-like key is not allowed in this file; the value is not shown` | A key containing `key`, `token`, `secret` or `password` in the personal file | Remove the key; keep credentials in the client configuration |
| `the bolt assignment is already frozen; use force to replace it` | `freeze` on a started bolt | Keep the frozen assignment, or run `freeze --force` to re-resolve deliberately |
| `bolt <id> has a frozen assignment; the level of a started bolt is not changed` | `complexity` on a frozen bolt | Set the level before bolt start; a deliberate change of a started bolt needs the removal of `models/assignment.json`, then `complexity` and `freeze` |
| `--set requires a non-empty --reason` | Override without a reason | Pass `--reason <text>` |
| Deny of an `Agent` call: `<type> must run on model <model> (bolt <id>, stage <key>); got <value>` | The `Agent` call of a verification role requests another model or effort | Spawn the role without `model` and `effort` or with the assigned values |
| `personal availability needs --probe or an explicit --available list` | `discover --personal` without a source of availability | Add `--probe` or `--available <ids>` |
| `no candidates for client <client>: the client has no list command and no candidate file was given; run the model-setup skill` | `discover` without a candidate file for a client without a list command | Prepare the candidate file and pass `--candidates` |
| `client <client>: discovery is <n> days old` (`doctor`) | `discovered_at` older than `discovery.max_age_days` | Run `model-setup` again |
| `bolt <id>: legacy executor field; use models.pin` (`doctor`) | A planned or in-progress bolt with `executor:` | Replace the field with `models.pin` |

`aidlc-models doctor` is the first diagnostic: it validates the three layers and prints the tier, model, effort and
deciding layers of every stage at every complexity level for the current person and client, with the flags
`fallback`, `clamped` and `failed`, followed by the warnings.

## 11. Operational notes

- Repository rules: `memory-bank/model-selection.yaml` of this repository holds the discovered `claude-code` profile
  (`fast: [haiku]`, `standard: [sonnet]`, `deep: [opus, fable]`, effort mapped one to one), `min_tier: deep` for
  `verify.security-verifier`, `discovery.max_age_days: 30` and a price table. With it the six roles resolve at
  complexity `medium` to the models of their definition frontmatter.
- Determinism: the same inputs give the same assignment; `resolve --json` prints it with keys sorted at every level, so
  outputs can be compared byte by byte.
- Model availability differs between people. A developer marks the models they cannot use in the personal file; the
  resolution then gives a valid assignment or an explicit refusal, never a call to an unavailable model.
- Discovery is repeated when the models of a client change or when `doctor` reports its age. A probe makes one minimal
  call per candidate and may cost a small amount; it runs only with `--probe`.
- A bolt in progress keeps its frozen assignment. To move a started bolt to new rules, the bolt owner runs
  `freeze --force` deliberately; the run records of earlier stages keep the old assignment.
- Files are read and written without following symbolic links: a link at a bolt file, at the frozen assignment or at a
  settings file written by `discover` is refused.
- Subprocesses (`orca`, list and probe commands) are started from argument arrays with timeouts, never through a
  shell; model ids are validated before they become arguments.
- Cost and quality are checked against the all-`deep` baseline with the procedure in
  [Cost and quality measurement](measurement.md).

## 12. Related documents

- [Configuration reference](configuration.md)
- [Cost and quality measurement](measurement.md)
- [Free model routing](free-routing.md)
- [Parallel bolt execution](../execution/guide.md)
- [Verified construction loop](../verification/loop.md)
- [Verifier and worker roles](../verification/roles.md)
- [AI-DLC methodology](../aidlc/methodology.md)
- [Vendoring and upgrade](../aidlc/vendoring.md)
