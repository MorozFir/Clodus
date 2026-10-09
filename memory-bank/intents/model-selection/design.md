---
intent: model-selection
phase: inception
status: approved
created: 2026-10-09T12:52:00Z
updated: 2026-10-09T13:40:00Z
---

# model-selection - Technical Design

Input: `requirements.md` (FR-1..FR-13), `system-context.md`. Standards: `memory-bank/standards/*`. This document fixes
schemas, defaults, algorithms and file ownership so that bolts without a dependency path can run in parallel
worktrees.

## 1. File ownership and conventions

| Bolt | Owned paths |
|------|-------------|
| `model-config-schema` | `integrations/specsmd/src/models/config/**`, `integrations/specsmd/src/schema/models-*.schema.json`, `.gitignore` (one entry), `integrations/specsmd/src/hook/bash-rules.ts` (local-settings rule only) and its test |
| `model-config-catalog` | `.specsmd/aidlc/model-catalog.yaml` (overlay), `vendor/specsmd/UPSTREAM.yaml` (overlay list only), `integrations/specsmd/src/models/catalog/**` |
| `model-resolution-core` | `integrations/specsmd/src/models/resolve/**`, `integrations/specsmd/src/models/complexity/**` |
| `model-resolution-cli` | `integrations/specsmd/src/bin/aidlc-models.ts`, `integrations/specsmd/bin/aidlc-models`, `integrations/specsmd/package.json` (`bin` entry), `integrations/specsmd/src/models/cli/**` |
| `model-resolution-discovery` | `integrations/specsmd/src/models/discover/**`, `integrations/specsmd/src/models/cli/discover.ts` |
| `model-delegation-executors` | `integrations/specsmd/src/models/delegate/**`, `integrations/specsmd/src/hook/pre-tool-use.ts` (Agent branch) and `src/hook/agent-rules.ts`, `integrations/specsmd/test/models-e2e/**` |
| `model-delegation-run-records` | `integrations/specsmd/src/models/runs/**`, `integrations/specsmd/src/models/report/**`, `integrations/specsmd/src/hook/subagent-stop.ts` (usage capture branch), `integrations/specsmd/src/schema/model-run.schema.json` |
| `model-delegation-aidlc-wiring` | `vendor/specsmd/patches/model-selection.patch` (also `skills/master/project-init.md`, `agents/master-agent.md`), new overlay skill `.specsmd/aidlc/skills/master/model-setup.md`, `vendor/specsmd/UPSTREAM.yaml` (patch entry), materialized targets of that patch, `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt*` (overlay), `.claude/agents/aidlc-*.md` (frontmatter comment only), `.claude/settings.json`, `memory-bank/model-selection.yaml` |
| `model-selection-docs-guide` | `docs/en/model-selection/**`, `docs/ru/model-selection/**`, `README.md`, `README.ru.md` |

Conventions: TypeScript in the existing workspace, bilingual `// EN:` / `// RU:` comments, argument arrays for every
subprocess, exit codes from `src/shared/exit-codes.ts`, schemas validated with the existing validator of
`aidlc-gate`.

Vocabulary in visible artifacts (`CLAUDE.md` §1): code and docs say "model", "tier", "effort", "client profile",
"executor", "delegated stage"; they do not say "LLM", "AI", "agent", "assistant". Client and model identifiers
(`claude-code`, `codex`, `opus`, provider model ids) appear only as configuration values, never as prose
attribution. Approved at CP3 (Q1).

## 2. Configuration schemas (`aidlc-models/v1`)

### 2.1 Scales

```yaml
tiers: [fast, standard, deep]          # ordered, low -> high
effort: [low, medium, high, max]       # ordered
complexity: [low, medium, high]
```

### 2.2 Built-in catalogue `.specsmd/aidlc/model-catalog.yaml`

```yaml
schema: aidlc-models-catalog/v1
tier_effort: { fast: low, standard: medium, deep: high }   # effort when no layer sets one
clients:                       # capability descriptors only: no model ids, no effort strings
  claude-code:
    executor_kinds: [subagent, orca]
    orca_agent: claude
    native_model_kind: alias     # Agent accepts aliases only; the alias list itself is discovered
    list_command: null           # no list command known for the client
    probe_command: [claude, -p, --model, "{model}", --max-turns, "1", --output-format, json, "Reply with: ok"]
  codex:
    executor_kinds: [orca]
    orca_agent: codex
    list_command: null
    probe_command: [codex, exec, -m, "{model}", "Reply with: ok"]
stages:
  <stage-key>: { tier: <tier> | by_complexity: { low: <tier>, medium: <tier>, high: <tier> }, effort?: <effort>, interactive?: true }
```

### 2.3 Project rules `memory-bank/model-selection.yaml`

```yaml
schema: aidlc-models/v1
default_client: claude-code
on_unavailable: nearest-higher        # nearest-higher | nearest-lower | fail
discovery: { max_age_days: 30 }
clients:                              # written by `aidlc-models discover`, editable by hand
  claude-code:
    discovered_at: 2026-10-09T13:40:00Z
    tiers:
      deep:     { models: [opus] }
      standard: { models: [sonnet] }
      fast:     { models: [haiku] }
    effort: { low: low, medium: medium, high: high, max: max }
    models:                           # provenance of each discovered model
      opus: { source: docs, probe: ok, effort: [low, medium, high, max] }
stages:
  verify.implementer: { by_complexity: { low: standard, medium: standard, high: deep } }
constraints:
  stages:
    verify.security-verifier: { min_tier: deep }
  forbidden_models: []
  allowed_models: null                # null = any
prices:                               # USD per 1M tokens, optional
  opus: { input: 0, output: 0 }
```

### 2.4 Personal settings `memory-bank/model-selection.local.yaml` (git-ignored)

```yaml
schema: aidlc-models-local/v1
client: claude-code
executor: auto                        # auto | orca | subagent
available_models: null                # null = all of the profile
unavailable_models: [opus]
clients: { claude-code: { tiers: { deep: { models: [opus, sonnet] } } } }
tiers: { deep: { effort: max } }
stages:
  construction.ddd.technical-design: { tier: standard, effort: high }
```

Rejected in the personal file: `constraints`, `prices`, `on_unavailable`, `default_client`; any key matching
`/(key|token|secret|password)/i`.

### 2.5 Model discovery (FR-14)

```text
discover(client, [--candidates file], [--probe], [--personal]):
  candidates = run profile.list_command if defined (argument array, timeout 20 s, parsed as one id per line or JSON)
               else read the candidate file prepared by the init skill (ids, proposed tier, effort levels, doc URL)
  validate every id against ^[A-Za-z0-9._:/@-]+$
  if --probe (confirmed by the developer): run profile.probe_command per candidate, 60 s timeout, record ok|failed
  project mode: write clients.<client>.{tiers, effort, models, discovered_at} into model-selection.yaml
  personal mode: write available_models / unavailable_models (from probe) into model-selection.local.yaml
```

The init skill (`project-init` step and `model-setup`) prepares the candidate file: it reads the client's current
official model documentation, proposes tiers and effort levels, shows them to the developer for confirmation, and
then calls `discover`. The tool never contains model ids; tests assert that `src/**` and `model-catalog.yaml`
contain none of the fixture ids.

Missing discovery: `verify.*` roles resolve to the model of their role definition frontmatter (source
`definition`); other delegated stages fail with exit 3 "run model discovery (model-setup)". `doctor` warns when
`discovered_at` is older than `discovery.max_age_days`.

## 3. Stage catalogue and default proposal

Stage keys are `<phase>.<scope>.<stage>` (or `<phase>.<stage>`). The proposal below is reviewed at CP3 (Q2).
Columns L/M/H are the complexity levels; one value means a fixed tier. Effort defaults to `tier_effort` unless given.

| Stage key | Tier (L / M / H) | Effort | Interactive | Notes |
|-----------|------------------|--------|-------------|-------|
| `master.route` | fast | low | yes | recommendation only |
| `inception.requirements` | deep | high | yes | recommendation only |
| `inception.context` | standard | medium | no | |
| `inception.units` | standard | high | no | |
| `inception.stories` | standard | medium | no | |
| `inception.bolt-plan` | standard | high | no | complexity rubric applied here |
| `inception.review` | standard | medium | yes | recommendation only |
| `construction.simple.plan` | standard / standard / deep | - | no | |
| `construction.simple.implement` | fast / standard / deep | - | no | |
| `construction.simple.test` | fast / standard / standard | - | no | |
| `construction.ddd.domain-model` | standard / deep / deep | - | no | |
| `construction.ddd.technical-design` | standard / deep / deep | - | no | |
| `construction.ddd.adr` | standard / deep / deep | - | no | |
| `construction.ddd.implement` | fast / standard / deep | - | no | |
| `construction.ddd.test` | fast / standard / standard | - | no | |
| `construction.spike.explore` | deep | high | no | |
| `construction.spike.document` | standard | medium | no | |
| `construction.tdd.plan` | standard / standard / deep | - | no | |
| `construction.tdd.report` | fast | low | no | |
| `verify.test-author` | standard / deep / deep | - | no | M equals current `opus` |
| `verify.implementer` | fast / standard / deep | - | no | M equals current `sonnet` |
| `verify.security-verifier` | deep | high | no | fixed |
| `verify.functional-verifier` | standard / deep / deep | - | no | |
| `verify.edge-case-auditor` | standard / deep / deep | - | no | |
| `verify.finding-refuter` | deep | high | no | fixed |
| `operations.build` | fast | low | no | |
| `operations.deploy` | standard | medium | yes | |
| `operations.verify` | standard | medium | no | |
| `operations.monitor` | fast | low | no | |

Compatibility (FR-2): before discovery the six `verify.*` roles keep their definition frontmatter; after a discovery
that maps `deep -> opus`, `standard -> sonnet`, they resolve at complexity `medium` to the same models.

## 4. Complexity rubric (FR-3)

Input: upstream `complexity` block (each 1..3) and `models.complexity.risk` flags
(`security`, `data-migration`, `public-interface`).

```text
score = avg_complexity + avg_uncertainty + max_dependencies + testing_scope      # 4..12
base  = low if score <= 6; medium if score <= 9; high otherwise
level = base raised by one step if risk has 1 flag; high if risk has >= 2 flags
missing block -> level medium, source defaulted
```

`bolt.md` frontmatter written by `aidlc-models complexity --bolt <id> [--set <level> --reason <text>]`:

```yaml
models:
  complexity:
    level: medium
    source: rubric            # rubric | override | defaulted
    score: 8
    risk: [public-interface]
    rationale: "score 8 (2+2+2+2), risk public-interface -> medium+1"
    override_reason: null
  pin: null                   # { tier | model, effort?, stages?: [<stage-key>] }
```

Calibration examples from existing bolts: `verification-gates-ledger` 3+1+1+2=7 -> medium;
`verification-gates-review-fixes` 3+2+3+3=11 -> high.

## 5. Resolution (FR-6, FR-7, FR-12)

```text
resolve(stage, bolt?, client?):
  if bolt has models/assignment.json with stage -> return frozen entry (source: frozen)
  level  = bolt.models.complexity.level or medium(defaulted)
  layers = [catalogue, project, bolt.pin (or legacy executor), personal]          # low -> high precedence
  tier   = last layer that sets tier for stage (by_complexity[level] or tier); per-field provenance kept
  effort = last layer that sets effort for stage, else personal tiers[tier].effort, else project/catalogue tier_effort
  model  = explicit model of a layer (pin or personal stage) if set
  apply constraints: clamp tier to [min_tier, max_tier]; drop forbidden / not allowed models   (clamp noted)
  client = --client or personal.client or project.default_client
  candidates = merged profile(client).tiers[tier].models minus unavailable minus forbidden
  if empty -> on_unavailable: walk tiers in policy direction within bounds; fail if exhausted (fallback noted)
  map effort via profile.effort (null if unsupported)
  output JSON with keys sorted, provenance per field
```

`aidlc-models freeze --bolt <id>` resolves every stage of the bolt type plus `verify.*` (for tdd-verified bolts) and
writes `memory-bank/bolts/<id>/models/assignment.json`; it is called by `bolt-start`.

## 6. Delegation (FR-8)

Executor choice: personal `executor`; `auto` means Orca if `orca status --json` reports a reachable runtime and
`orca worktree current --json` resolves the current directory, else native subagent.

| Executor | Launch | Constraint |
|----------|--------|------------|
| `orca` | `orca orchestration worker-start --worktree current --agent <profile.orca_agent> --model <model> [--effort <effort>] --spec <stage brief>` | effort omitted when mapped to `null` |
| `subagent` | client-native subagent with `model` and `effort` | model must match `native_model_pattern`, else exit with an explicit error |
| `session` | stage runs in the main session | interactive stages; resolution printed as recommendation |

`aidlc-models delegate --stage <key> --bolt <id> --dry-run` prints the executor and the exact argument array; the
orchestrator runs it (Orca) or uses it for the native spawn (subagent).

Hook enforcement (`PreToolUse`, matcher extended to `Agent`): for `subagent_type` matching `aidlc-*` while a bolt
is active, the hook resolves the role stage; a missing `model` is filled through `updatedInput`; a conflicting
`model` is denied with the expected value. Verified at CP3 on Claude Code 2.1.295: a `PreToolUse` hook on `Agent` that
returned `updatedInput` with `model: haiku` for a call requesting `sonnet` made the subagent run on `claude-haiku-5-5`
(model field of the subagent transcript). `effort` set through `updatedInput` is not observable in the transcript and
is checked in `delegation-e2e-scenarios`; the deny path stays as the fallback.

## 7. Run records (FR-9, FR-10)

`memory-bank/bolts/<id>/model-runs.jsonl` (intent-level stages: `memory-bank/intents/<intent>/model-runs.jsonl`),
schema `aidlc-model-run/v1`:

```json
{"ts":"2026-10-09T12:00:00Z","stage":"verify.implementer","bolt":"x","client":"claude-code","executor":"subagent",
 "tier":"standard","model":"sonnet","effort":"medium","complexity":{"level":"medium","source":"rubric"},
 "provenance":{"tier":"catalogue","effort":"catalogue","model":"profile"},"notes":[],
 "outcome":"completed","usage":{"input_tokens":null,"output_tokens":null},"cost_usd":null}
```

Writers: `aidlc-models record` (orchestrator, Orca workers: usage from `orca orchestration worker-show --json` if
present) and `aidlc-hook subagent-stop` (reads `agent_transcript_path` from the hook input and sums `message.usage`
of the subagent transcript; verified at CP3 that the transcript carries `message.model` and `message.usage`). `bolt-complete` renders a summary
table into `bolt.md`. `aidlc-models report` aggregates records; the what-if baseline reprices recorded tokens at the
baseline tier's first candidate.

## 8. CLI `aidlc-models`

| Command | Purpose | Exit codes |
|---------|---------|------------|
| `resolve --stage --bolt? --client? --json` | one assignment | 0 ok, 3 no possible tier, 5 config error |
| `freeze --bolt` | write frozen assignment | 0, 3, 5 |
| `complexity --bolt [--set --reason]` | compute or override level | 0, 5 |
| `delegate --stage --bolt --dry-run` | executor and arguments | 0, 3, 5 |
| `record --bolt --stage ...` | append run record | 0, 5 |
| `report --bolt|--intent [--baseline]` | cost and quality | 0, 5 |
| `doctor [--client]` | validate layers, effective table, discovery age | 0 all resolve, 3 some fail, 5 config error |
| `discover --client [--candidates] [--probe] [--personal]` | model discovery | 0, 4 probe failures only, 5 config error |

## 9. Changes to vendored AI-DLC files (patch `model-selection`)

- `skills/inception/bolt-plan.md`: after the complexity assessment, run `aidlc-models complexity`, set risk flags,
  show the level in the bolt summary; Checkpoint 3 lists levels for override.
- `skills/construction/bolt-start.md`: `aidlc-models freeze` at start; for each stage, `aidlc-models delegate` and run
  the stage on the returned executor; interactive checkpoints stay in the session; record outcomes.
- `skills/master/project-init.md`: new step "Model discovery" for each client the team uses (candidate file from
  current official docs, developer confirmation, optional probe, `aidlc-models discover`).
- New overlay skill `skills/master/model-setup.md`: the same step for initialized projects and for re-discovery;
  `agents/master-agent.md` lists it and offers personal discovery when `model-selection.local.yaml` is missing.
- `agents/master-agent.md`, `agents/inception-agent.md`, `agents/operations-agent.md`: on activation print the
  recommended model of the session stage (`resolve`) when it differs from the session.
- `templates/construction/bolt-template.md`: `models` block.
- Overlay `tdd-verified-construction-bolt.md`: spawn of each role uses `resolve` output; record per role run.

## 10. CP3 decisions

1. Q1 Vocabulary: approved. Code and docs may say "model", "tier", "effort", "client profile"; no "LLM", "AI",
   "agent", "assistant"; client and model identifiers only as configuration values.
2. Q2 Default stage table of section 3: accepted as proposed (no objection).
3. Q3 Model ids (CP4 decision): not hard-coded anywhere; discovered at AI-DLC initialization (section 2.5, FR-14).
   The CP3 research (Codex: `gpt-6-astra`, `gpt-6.1-sol`, `gpt-6-sol`, `gpt-6-luna`; effort strings model-dependent)
   is only an input example for the first discovery run of this repository.
4. Q4 `updatedInput` on `Agent`: verified (section 6). Primary path: fill or replace `model` (and `effort`) via
   `updatedInput`; deny path kept.
5. Q5 Measurement: approved as proposed; procedure in `model-selection-docs-guide`, execution in Operations.
