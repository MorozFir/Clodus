---
intent: model-selection
phase: inception
status: complete
created: 2026-10-09T12:30:22.000Z
updated: 2026-10-09T13:40:00.000Z
git:
  schema: aidlc-git-state/v2
  topic_branch: null
  target_branch: dev
  topic_worktree: null
---

# Requirements: model-selection

## Intent Overview

Let AI-DLC assign different tiers of LLM models (and reasoning effort) to its stages, roles and tools, and delegate
bolt work to models chosen by the estimated complexity of the bolt. Assignments come from three layers: built-in
defaults shipped with the toolkit, project rules committed in `memory-bank/`, and personal settings of a developer in
a dedicated git-ignored local artifact. The selection is client- and provider-agnostic (Claude Code, Codex CLI and other
clients supported by Orca), honours models that are unavailable to a given person, and is recorded for every
delegation so that cost and quality can be measured.

Original user requirement (translated): make it possible to assign different tiers of LLM models to different AI-DLC
stages. There must be common project rules stored in `memory-bank/` and a way for a user to specify personally, in
local artifacts, which models to use. AI-DLC tasks must be assessed by complexity level and delegated to different LLM
models. Fixed models and their tiers apply only to the built-in stages of AI-DLC agents and tools.

Clarification (Checkpoint 4, 2026-10-09): the models currently available are determined during AI-DLC
initialization, not hard-coded (FR-14).

Clarifications (Checkpoint 1, 2026-10-09):

1. Tiers are abstract and mapped to concrete models; other clients and providers must be supported.
2. Built-in AI-DLC stages and roles have a fixed default tier; other work gets its tier from the complexity
   assessment. Project rules and personal settings may override the built-in defaults.
3. Precedence: personal settings > project rules > built-in defaults; the project may set constraints that personal
   settings cannot bypass. AI-DLC settings live in their own dedicated artifact (not in `CLAUDE.local.md`).
4. Complexity is assessed per bolt; the alternatives (story, stage, task) are evaluated in this document
   (section "Complexity granularity analysis").
5. Work at another tier is delegated to subagents; when Orca orchestration is available, delegation goes through
   Orca workers.
6. The tier is never raised automatically (no escalation on failed attempts); every delegation is recorded.
7. Success: lower cost and higher quality of work. People without access to some models must be supported. Reasoning
   effort is configurable.

Current state (brown-field):

- Six verification-loop subagents pin the model in frontmatter (`model: opus` for `aidlc-test-author`,
  `aidlc-security-verifier`, `aidlc-functional-verifier`, `aidlc-edge-case-auditor`, `aidlc-finding-refuter`;
  `model: sonnet` for `aidlc-implementer`); `specsmd-*` agents run on the model of the current session.
- `bolt.md` carries the upstream `complexity` block (`avg_complexity`, `avg_uncertainty`, `max_dependencies`,
  `testing_scope`) and an informal `executor: opus|sonnet` field that no tool reads.
- `orca orchestration worker-start` accepts `--agent <client>`, `--model <provider model id>` and `--effort <level>`
  for Claude, Codex, Cursor, Antigravity and Muse clients.

## Business Goals

| Goal | Success Metric | Priority |
|------|----------------|----------|
| Lower cost of AI-DLC work | Cost of the reference bolt set with the shipped defaults is at least 25% lower than the all-`deep` baseline (computed from recorded usage and the price table) | Must |
| No loss, and a gain, in quality | Seeded-defect recall of each verifier role on the calibration corpus is not lower than the current baseline; first-round `done` rate of `high`-complexity bolts is not lower than baseline | Must |
| Deterministic, auditable model choice | Every delegation has a run record with resolved client, model, effort, tier and the layer that decided it; `resolve` is reproducible from the same inputs | Must |
| Works for people with restricted model access | A person who marks a model unavailable gets a valid assignment or an explicit refusal, never a call to the unavailable model | Must |
| Portable across clients and providers | The same project rules resolve for Claude Code and Codex CLI; a bolt stage runs through an Orca worker on a non-Claude client | Should |

---

## Complexity granularity analysis

Options for the unit of complexity assessment that drives the tier of non-fixed work:

| Unit | Delegation boundary exists | Determinism / auditability | Planning cost | Fit | Verdict |
|------|----------------------------|----------------------------|---------------|-----|---------|
| Bolt | Yes: a bolt is executed as one session with stages; each stage can be one subagent | Assessed once at bolt planning, stored in `bolt.md`, reviewed at Checkpoint 3 | Low: reuses the upstream `complexity` block | Matches the unit of work, ownership and verification | **Chosen** (primary) |
| Story | No: stories of one bolt are implemented together in the same stage; a story cannot get its own model without splitting stages | Good, but many values per bolt and no consumer | Medium: every story needs a score | Inputs to the bolt score (upstream already aggregates story scores) | Used only as input to the bolt score |
| Stage | Yes | Fixed per stage in the built-in catalogue | None at runtime | Stages differ by nature (review vs. drafting), not by bolt size | Covered by the fixed built-in stage tiers, combined with the bolt level (FR-3) |
| Task (runtime) | Yes, but ad hoc | Low: decided by a model at runtime, varies between runs, extra model call per task | High | Hard to review, test and compare | Rejected |

Result: tier = f(stage, bolt complexity level). Each built-in stage defines either a fixed tier or a mapping
`low|medium|high -> tier`; the bolt complexity level selects the column.

---

## Functional Requirements

### FR-1: Tier and effort model
- **Description**: Define an ordered set of abstract tiers `fast < standard < deep` and an abstract effort scale
  `low < medium < high < max`. A client profile maps each tier to an ordered list of candidate models of that client
  (provider model ids or client aliases) and maps abstract effort to the client's effort values (or marks effort as
  unsupported). The toolkit ships only client capability descriptors (`claude-code`, `codex`; other Orca clients by
  configuration): executor kinds, Orca agent id, native model pattern, optional list and probe command templates. No
  model id is hard-coded: tier candidates and effort values come from model discovery (FR-14).
- **Acceptance Criteria**: the schema rejects unknown tiers and effort levels; a profile without a candidate for a tier
  is valid only if the tier is marked unsupported for that client; effort mapping is total for clients that support
  effort; for clients without effort support the resolved effort is `null` and the run record says so.
- **Priority**: Must
- **Related Stories**: (to be defined)

### FR-2: Built-in stage catalogue
- **Description**: The toolkit ships a fixed catalogue of built-in AI-DLC stage keys with default tier and effort.
  It covers the agents and tools of AI-DLC only: inception skills (requirements, context, units, stories, bolt-plan,
  review), construction stages of each bolt type (simple, ddd, spike, tdd-verified), verification-loop roles
  (`test-author`, `implementer`, `security-verifier`, `functional-verifier`, `edge-case-auditor`, `finding-refuter`),
  operations stages and master routing. A catalogue entry is either a fixed tier or a complexity mapping
  `{low, medium, high} -> tier`. Agents and tools outside AI-DLC are not in the catalogue.
- **Acceptance Criteria**: every stage key used by an AI-DLC agent definition, skill or bolt type resolves to a
  catalogue entry (checked by a test that scans the definitions); the catalogue contains no model id; without
  discovered models the verification-loop roles keep the model of their definition frontmatter, so behaviour is
  unchanged until discovery runs; with a discovery result that maps `deep -> opus`, `standard -> sonnet`, the
  assignment at complexity `medium` equals the current frontmatter.
- **Priority**: Must
- **Related Stories**: (to be defined)

### FR-3: Bolt complexity assessment
- **Description**: Bolt planning (inception `bolt-plan` and construction replanning) records a complexity level
  `low|medium|high` in `bolt.md`, derived by a deterministic rubric from the upstream `complexity` block
  (`avg_complexity`, `avg_uncertainty`, `max_dependencies`, `testing_scope`) plus a `risk` flag (security-sensitive
  code, data migration, public interface change). The rubric result, its inputs and a one-line rationale are stored;
  a human may override the level at Checkpoint 3 or later, and the override is stored with its reason.
- **Acceptance Criteria**: the same inputs always give the same level (table-driven tests over the rubric); a bolt
  without the new field resolves as `medium` and the resolution records `complexity: defaulted`; an override is
  visible in `bolt.md` and in the run record (`complexity_source: override`).
- **Priority**: Must
- **Related Stories**: (to be defined)

### FR-4: Project rules artifact
- **Description**: A committed artifact `memory-bank/model-selection.yaml` (schema `aidlc-models/v1`) holds project
  rules: client profiles or profile overrides, per-stage overrides (tier, effort, complexity mapping), constraints
  (`min_tier` and `max_tier` per stage, allowed and forbidden models), the default client, discovery settings
  (`max_age_days`), the discovered client profiles (written by `aidlc-models discover`, FR-14), and an optional price
  table (per model, per million input and output tokens) for cost reporting.
- **Acceptance Criteria**: the file is validated against the schema with error messages naming the path and the
  offending key; unknown stage keys are errors; missing file is equivalent to an empty rule set.
- **Priority**: Must
- **Related Stories**: (to be defined)

### FR-5: Personal settings artifact
- **Description**: A dedicated git-ignored artifact `memory-bank/model-selection.local.yaml` (same schema, personal
  subset) lets a developer set their client, per-stage and per-tier overrides, effort overrides, and the list of
  models available or unavailable to them. It never holds credentials.
- **Acceptance Criteria**: the path is in `.gitignore`; the bash guard hook refuses `git add` of the file; a key that
  is project-only (constraints, price table) in the personal file is an error; the schema rejects keys that look like
  secrets (`*key*`, `*token*`, `*secret*`).
- **Priority**: Must
- **Related Stories**: (to be defined)

### FR-6: Deterministic resolution
- **Description**: A CLI `aidlc-models resolve --stage <key> [--bolt <id>] [--client <id>] --json` merges built-in
  defaults, project rules and personal settings (personal > project > built-in), applies the bolt complexity level,
  enforces project constraints after the merge (a personal override that violates a constraint is clamped to the
  constraint and reported), selects the first available candidate model of the resulting tier for the client, and maps
  effort. Output: client, model, effort, tier, complexity level and source, the layer that decided each field, and
  any clamping or fallback.
- **Acceptance Criteria**: table-driven tests cover each precedence pair, constraint clamping, missing layers and
  each complexity level; the same inputs give byte-identical JSON; the bolt `verification:` snapshot pattern is
  followed: the resolved assignment of each stage is frozen in the bolt at bolt start so that later edits of the
  settings do not change a bolt in progress.
- **Priority**: Must
- **Related Stories**: (to be defined)

### FR-7: Unavailable models
- **Description**: When no candidate of the resolved tier is available to the person (personal availability list,
  project forbidden list, or client profile), resolution follows the project policy `on_unavailable`:
  `nearest-higher` (default; next higher tier within `max_tier`), `nearest-lower` (within `min_tier`) or `fail`.
  This is a selection fallback at resolve time, not an escalation after failed attempts.
- **Acceptance Criteria**: tests cover each policy, the boundary at `min_tier`/`max_tier`, and the case where no tier
  is possible; `fail` and the impossible case exit non-zero with a message naming the stage, the tier and the
  unavailable models; a fallback is recorded as `fallback: <from-tier> -> <to-tier>`.
- **Priority**: Must
- **Related Stories**: (to be defined)

### FR-8: Delegation through subagents and Orca workers
- **Description**: Orchestrating agents delegate a stage whose resolved assignment differs from the running session
  to an executor started with the resolved model and effort: an Orca worker
  (`orca orchestration worker-start --agent <client> --model <id> --effort <level>`) when Orca orchestration is
  reachable, otherwise a native subagent of the current client (Claude Code: `Agent` with the model alias and the
  agent-definition effort). Interactive inception and checkpoint dialogue stays in the main session; for it the
  resolution is shown as a recommendation (the model to switch to). The resolved assignment for the verification-loop
  roles is applied on spawn instead of the fixed frontmatter value.
- **Acceptance Criteria**: with Orca reachable, a stage delegation starts a worker with exactly the resolved
  `--agent/--model/--effort` (verified against a recorded command in an E2E test with a stub `orca`); without Orca,
  the subagent spawn uses the resolved model; a stage whose resolved model cannot be expressed by the native mechanism
  (for example a full provider model id where only aliases are accepted, or a non-Claude client) without Orca fails
  with an explicit message instead of silently running on another model.
- **Priority**: Must
- **Related Stories**: (to be defined)

### FR-9: Run records
- **Description**: Every delegation appends a record to `memory-bank/bolts/<bolt-id>/model-runs.jsonl` (or to an
  intent-level file for inception stages): timestamp, stage key, bolt, client, model, effort, tier, complexity level
  and source, deciding layer per field, fallback/clamp notes, executor (`orca`|`subagent`|`session`), outcome
  (completed, failed, gate result where applicable) and usage (input/output tokens, cost) when the executor reports
  it. `bolt.md` gets a summary table on bolt completion.
- **Acceptance Criteria**: records validate against a JSON schema; a missing usage figure is `null`, never guessed;
  the record never contains prompt content or credentials; tests check append-only behaviour and summary rendering.
- **Priority**: Must
- **Related Stories**: (to be defined)

### FR-10: Cost and quality report
- **Description**: `aidlc-models report [--bolt <id>|--intent <id>] [--baseline <tier>]` aggregates run records into
  cost per stage, tier and model, and quality signals (gate results, verification rounds, escalations, confirmed
  findings) and compares cost with a what-if baseline computed from the same usage at the baseline tier prices.
- **Acceptance Criteria**: the report is reproducible from the records and the price table; stages without usage are
  listed as "usage unknown"; tested on fixture records.
- **Priority**: Should
- **Related Stories**: (to be defined)

### FR-11: Validation and diagnostics
- **Description**: `aidlc-models doctor` validates the three layers, reports the effective assignment table for every
  built-in stage and complexity level for the current person and client, and flags stages that resolve through a
  fallback or fail.
- **Acceptance Criteria**: exit code 0 only when every built-in stage resolves; output lists each stage with tier,
  model, effort and deciding layer; tested on fixture configurations.
- **Priority**: Must
- **Related Stories**: (to be defined)

### FR-12: Legacy `executor` field migration
- **Description**: The informal `bolt.md` field `executor: <model>` is replaced by the schema field for a bolt-level
  pin (`models.pin: {tier|model, effort}`), honoured by resolution as a bolt override between project rules and
  personal settings. Existing completed bolts are migrated or left untouched with a documented reading rule.
- **Acceptance Criteria**: a planned bolt with `executor:` resolves as if pinned and `doctor` warns about the legacy
  field; completed bolts are not rewritten without a maintenance-log entry.
- **Priority**: Should
- **Related Stories**: (to be defined)

### FR-13: Documentation
- **Description**: Bilingual documentation (`docs/en/...`, `docs/ru/...`, README files if affected) describes tiers,
  effort, the stage catalogue, the three layers and precedence, constraints, unavailable models, complexity rubric,
  delegation with and without Orca, run records and the report, with configuration examples.
- **Acceptance Criteria**: en and ru trees have the same files and sections; examples validate against the schema in
  a test.
- **Priority**: Must
- **Related Stories**: (to be defined)

### FR-14: Model discovery at AI-DLC initialization
- **Description**: Available models are discovered, not hard-coded. AI-DLC project initialization (`project-init`,
  and a re-runnable `model-setup` skill for already initialized projects) runs `aidlc-models discover` per client:
  candidates come from the client's list command when its profile defines one, otherwise from a candidate list that
  the init skill compiles from the client's current official documentation and the developer confirms; each
  candidate can be probed with the profile's probe command (one minimal non-interactive call); the developer confirms
  the tier and the supported effort levels of each model. The project result (tier candidates, effort mapping,
  sources, `discovered_at`) is written to `memory-bank/model-selection.yaml`; the personal availability result is
  written to `memory-bank/model-selection.local.yaml`. A developer without the personal file is offered personal
  discovery on the first AI-DLC activation.
- **Acceptance Criteria**: the catalogue and the source code contain no model id (test scans them against the
  discovered ids of fixtures); `discover` writes only through validated schemas and records the source of every model
  (`list`, `docs`, `manual`) and the probe result; probing is skipped unless confirmed and runs at most one call per
  candidate with a timeout; `doctor` warns when `discovered_at` is older than `discovery.max_age_days` (default 30)
  and when a launch reports an unknown model, suggesting re-discovery; resolution with no discovered models for the
  client falls back to the role definition model for `verify.*` roles and fails with a "run model discovery" message
  for other delegated stages.
- **Priority**: Must
- **Related Stories**: (to be defined)

---

## Non-Functional Requirements

### Performance
| Requirement | Metric | Target |
|-------------|--------|--------|
| Resolution latency | wall time of `aidlc-models resolve` | < 500 ms p95 on a developer machine |
| Delegation overhead | extra tool calls per delegated stage for selection | 1 (`resolve`) |

### Security
| Requirement | Standard | Notes |
|-------------|----------|-------|
| No credentials in settings | schema rejects secret-like keys | provider keys stay in client configuration |
| Personal file stays local | git-ignore plus guard hook | refuses staging of `model-selection.local.yaml` |
| No prompt content in run records | schema of run records | only metadata and usage numbers |
| Commands built from settings | argument arrays, no shell strings | model ids validated against `^[A-Za-z0-9._:/@-]+$` before use in `orca` arguments |

### Reliability
| Requirement | Metric | Target |
|-------------|--------|--------|
| Backward compatibility | behaviour without new artifacts | identical model use to the current frontmatter |
| Determinism | repeated `resolve` with the same inputs | byte-identical output |
| Frozen assignment | settings edited during a bolt | no change for the bolt in progress |

### Compatibility
| Requirement | Standard | Notes |
|-------------|----------|-------|
| Upstream AI-DLC | `aidlc-sync verify` passes | changes to `.specsmd/aidlc/**` go through recorded patches or overlays |
| Clients | Claude Code, Codex CLI | other Orca clients by configuration |

---

## Constraints

### Technical Constraints

**Project-wide standards**: Required standards will be loaded from memory-bank standards folder by Construction Agent

**Intent-specific constraints**:
- Implementation lives in the existing TypeScript workspace `integrations/specsmd` as a new CLI `aidlc-models`,
  reusing the shared CLI primitives and schema validation of `aidlc-gate`.
- Claude Code `Agent` accepts only model aliases (`opus`, `sonnet`, `haiku`, `fable`); full provider model ids are
  usable only through Orca workers or client configuration.
- A running session cannot change its own model; only delegated stages run at another tier.
- Changes to vendored `.specsmd/aidlc/**` and `.claude/agents/specsmd-*.md` keep the pristine/patch model of
  `aidlc-sync`.

### Business Constraints
- No automatic tier escalation after failed attempts.
- Model availability differs between people; the project cannot assume every model is available to everyone.

---

## Assumptions

| Assumption | Risk if Invalid | Mitigation |
|------------|-----------------|------------|
| Orca reachability can be detected locally (`orca status` or environment) | Wrong executor chosen | explicit setting `executor: orca|subagent|auto` in personal settings |
| Executors report token usage for at least Claude Code subagents and Orca workers | Cost metric incomplete | usage `null`, report marks it; price comparison only on recorded usage |
| The upstream `complexity` block is filled in planned bolts | Rubric has no input | default level `medium`, `doctor` warning |
| Abstract effort maps meaningfully to each client | Effort ignored on some clients | per-client mapping with explicit `unsupported` |

---

## Open Questions

| Question | Owner | Due Date | Resolution |
|----------|-------|----------|------------|
| Default policy for unavailable models: `nearest-higher` (quality first) or `nearest-lower` (cost first) | Product owner | Checkpoint 2 | Resolved at CP2: proposed default `nearest-higher` kept (no objection); revisit at CP3 |
| Default tier/effort values of the built-in catalogue (proposal is made in `design` and reviewed at Checkpoint 3) | Product owner | Checkpoint 3 | Resolved at CP3: design section 3 accepted |
| Reference bolt set and the measurement procedure for the cost and quality goals | Product owner | Checkpoint 3 | Resolved at CP3: design section 10 item 5 |
