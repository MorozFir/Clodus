# AI-DLC methodology in this repository

[Русский](../../ru/aidlc/methodology.md)

## 1. Purpose

This guide explains how the AI-DLC methodology from specs.md works in this repository: the phases, the memory bank,
the artifact hierarchy intent -> unit -> story -> bolt, the bolt types with their stages and checkpoints, the
completion and validation scripts, the symbolic identifiers and the Gitflow branch naming. It describes the
materialized (patched) files under `.specsmd/aidlc/`, not the upstream documentation site; where upstream wording
differs, the behavior of the patched files applies. How the base is pinned, patched and upgraded is described in
[Vendoring and upgrade](vendoring.md).

## 2. Components

AI-DLC has no runtime engine. It consists of Markdown instruction files and three Node.js scripts; the project state
lives in Markdown files with YAML frontmatter under `memory-bank/`. A phase advances only when its instruction files
are followed and the frontmatter of the affected artifacts is updated.

| Component | Location | Role |
|-----------|----------|------|
| Command files | `.claude/commands/specsmd-*.md` | Entry points of the phases; each one loads a phase definition file |
| Role definition copies | `.claude/agents/specsmd-*.md` | Copies of the command files with a `name` field in the frontmatter |
| Phase definition files | `.specsmd/aidlc/agents/` | Phase rules, menus, workflows and checkpoints |
| Skill files | `.specsmd/aidlc/skills/` | Step-by-step procedures of one phase operation each |
| Templates | `.specsmd/aidlc/templates/` | Artifact templates, bolt type definitions and standards guides |
| Memory-bank schema | `.specsmd/aidlc/memory-bank.yaml` | Directory layout, naming, ownership, timestamp conventions |
| Context configuration | `.specsmd/aidlc/context-config.yaml` | Standards files loaded at the start of each phase |
| Scripts | `.specsmd/aidlc/scripts/` | `bolt-complete.cjs`, `artifact-validator.cjs`, `status-integrity.cjs` |
| Project state | `memory-bank/` | Intents, units, stories, bolts, standards, logs |

All files under `.specsmd/aidlc/`, `.claude/commands/specsmd-*.md` and `.claude/agents/specsmd-*.md` are generated
from the pinned upstream copy and a recorded patch set; they are never edited in place (see
[Vendoring and upgrade](vendoring.md)).

## 3. Phases and entry points

| Phase | Command file | Invocation | Phase definition | Skills | Checkpoints |
|-------|--------------|------------|------------------|--------|-------------|
| Routing | `.claude/commands/specsmd-master-agent.md` | `/specsmd-master-agent` | `.specsmd/aidlc/agents/master-agent.md` | `project-init`, `analyze-context`, `route-request`, `explain-flow`, `answer-question` | none |
| Inception | `.claude/commands/specsmd-inception-agent.md` | `/specsmd-inception-agent` | `.specsmd/aidlc/agents/inception-agent.md` | `navigator`, `intent-create`, `intent-list`, `requirements`, `context`, `units`, `story-create`, `bolt-plan`, `review`, `vibe-to-spec` | `CP1`-`CP4` |
| Construction | `.claude/commands/specsmd-construction-agent.md` | `/specsmd-construction-agent --unit=<unit> [--bolt-id=<bolt>]` | `.specsmd/aidlc/agents/construction-agent.md` | `bolt-list`, `bolt-start`, `bolt-status`, `bolt-replan`, `navigator`, `prototype-apply` | defined by the bolt type |
| Operations | `.claude/commands/specsmd-operations-agent.md` | `/specsmd-operations-agent --unit=<unit>` | `.specsmd/aidlc/agents/operations-agent.md` | `navigator`, `build`, `deploy`, `verify`, `monitor` | 4 approvals |

Routing: when `memory-bank/standards/` is missing, the routing phase runs `explain-flow` and then `project-init`,
which creates `memory-bank/standards/*.md` from `.specsmd/aidlc/templates/standards/catalog.yaml` and writes
`memory-bank/project.yaml`. Otherwise it runs `analyze-context` (the project state is inferred from the memory-bank
artifacts) and `route-request` (the next phase is proposed).

Construction never selects a bolt on its own: without `--bolt-id` it runs `bolt-list` and asks which bolt to start.
A bolt that does not exist must first be planned by the inception skill `bolt-plan`.

## 4. Memory-bank layout

The layout is defined by `.specsmd/aidlc/memory-bank.yaml` (keys `structure`, `schema`, `naming`, `conventions`).

```text
memory-bank/
├── project.yaml
├── story-index.md
├── standards/
│   ├── tech-stack.md
│   ├── coding-standards.md
│   ├── system-architecture.md
│   ├── data-stack.md
│   └── decision-index.md
├── intents/
│   └── {intent-slug}/
│       ├── requirements.md
│       ├── system-context.md
│       ├── units.md
│       ├── inception-log.md
│       └── units/
│           └── {unit-slug}/
│               ├── unit-brief.md
│               ├── construction-log.md
│               └── stories/
│                   └── {story-slug}.md
├── bolts/
│   └── {unit-slug}-{bolt-slug}/
│       ├── bolt.md
│       └── <stage artifacts>
└── operations/
```

| Path | Created by | Content |
|------|------------|---------|
| `project.yaml` | `project-init` | `project_type`, `initialized_at` |
| `standards/` | `project-init` | Tech stack, coding standards, architecture, data stack; `decision-index.md` lists ADRs of DDD bolts |
| `story-index.md` | inception | Project-wide story index (mode `single-file`) |
| `intents/{intent-slug}/` | inception | Requirements, system context, unit list, inception log |
| `units/{unit-slug}/` | inception, construction | Unit brief, construction log, stories |
| `bolts/{unit-slug}-{bolt-slug}/` | inception (plan), construction (execution) | `bolt.md` and the stage artifacts of the bolt type |
| `operations/` | operations | Deployment and monitoring context |

Ownership (`schema.ownership`): `inception` writes intents, units, stories, the story index and bolts; `construction`
writes units, bolts and the decision index; `operations` writes operations. Every timestamp in frontmatter and logs
has the form `YYYY-MM-DDTHH:MM:SSZ` (`conventions.timestamps`), date and time.

Context loading (`.specsmd/aidlc/context-config.yaml`): construction requires `standards/tech-stack.md` and
`standards/coding-standards.md` (warning when missing) and loads `standards/system-architecture.md`,
`standards/api-conventions.md` and `standards/ux-guide.md` when present; inception reads `project.yaml` and
`standards/tech-stack.md` when present.

## 5. Intent -> unit -> story -> bolt

```mermaid
flowchart LR
  I[Intent] -->|decomposed into| U[Unit]
  U -->|described by| S[Story]
  U -->|executed in| B[Bolt]
  B -->|delivers| S
  B -->|requires_bolts| B2[Bolt]
```

| Artifact | File | Key frontmatter | Statuses |
|----------|------|-----------------|----------|
| Intent | `intents/{intent-slug}/requirements.md` | `intent`, `phase`, `status` | `draft`, `units-defined`, `construction`, `complete` |
| Unit | `units/{unit-slug}/unit-brief.md` | `unit`, `intent`, `unit_type`, `default_bolt_type`, `status` | `draft`, `stories-defined`, `in-progress`, `complete` |
| Story | `stories/{story-slug}.md` | `id`, `unit`, `intent`, `priority`, `assigned_bolt`, `implemented`, `status` | `draft`, `ready`, `complete` |
| Bolt | `bolts/{unit-slug}-{bolt-slug}/bolt.md` | `id`, `unit`, `intent`, `type`, `stories`, `requires_bolts`, `enables_bolts`, `requires_units`, `blocks`, `complexity`, `current_stage`, `stages_completed` | `planned`, `in-progress`, `blocked`, `complete` |

- An intent is a feature or capability with functional and non-functional requirements.
- A unit is an independently deliverable slice of an intent. `unit_type` and `default_bolt_type` select the bolt type.
- A story has the sections User Story, Acceptance Criteria, Technical Notes, Dependencies, Edge Cases and Out of
  Scope; acceptance criteria and edge cases are the input of construction and of the tests.
- A bolt is one execution session over a small group of stories (typically up to five or six) of one unit. Order
  between bolts is expressed by `requires_bolts` and `enables_bolts`, never by numbering.

Example `bolt.md` frontmatter during execution:

```yaml
---
id: indexer-core-chunking
unit: indexer-core
intent: rag-indexing
type: simple-construction-bolt
status: in-progress
stories: [chunk-markdown-files]
created: 2026-10-05T13:50:00Z
started: 2026-10-06T09:00:00Z
completed: null
current_stage: implement
stages_completed:
  - name: plan
    completed: 2026-10-06T09:30:00Z
    artifact: implementation-plan.md
requires_bolts: [indexer-core-foundation]
enables_bolts: []
requires_units: []
blocks: false
complexity:
  avg_complexity: 2
  avg_uncertainty: 1
  max_dependencies: 1
  testing_scope: 2
---
```

## 6. Inception and its checkpoints

Inception runs with four human checkpoints; between `CP2` and `CP3` the skills continue without questions.

| Checkpoint | Skill | Decision |
|------------|-------|----------|
| `CP1` | `requirements` | Answers to the clarifying questions |
| `CP2` | `requirements` | Approval of `requirements.md` |
| `CP3` | `review` | Approval of all artifacts: system context, units, stories, bolt plan |
| `CP4` | `review` | Ready for construction |

Order of skills: `intent-create` -> `requirements` (`CP1`, `CP2`) -> `context` -> `units` -> `story-create` ->
`bolt-plan` -> `review` (`CP3`, `CP4`).

Bolt type selection in `bolt-plan`:

1. `default_bolt_type` from the frontmatter of `unit-brief.md` when present.
2. Otherwise by `unit_type`: `frontend` and `cli` -> `simple-construction-bolt`; `backend` or unspecified ->
   `ddd-construction-bolt`.
3. A story with uncertainty 3 gets a `spike-bolt` first.
4. Project rule (`CLAUDE.md` section 7): units that produce source code set
   `default_bolt_type: tdd-verified-construction-bolt`; documentation-only and spike work keep
   `simple-construction-bolt` and `spike-bolt`. A bolt may override `type` in its `bolt.md`.

## 7. Construction: bolt types, stages and checkpoints

A bolt type is a definition file under `.specsmd/aidlc/templates/construction/bolt-types/`. The skill `bolt-start`
loads the file named by the `type` field of `bolt.md` and follows its stages, activities, artifacts and checkpoints.

| Bolt type | Stages | Stage artifacts | Origin |
|-----------|--------|-----------------|--------|
| `ddd-construction-bolt` | `Domain Model` -> `Technical Design` -> `ADR Analysis (Optional)` -> `Implement` -> `Test` | `ddd-01-domain-model.md`, `ddd-02-technical-design.md`, `adr-{n}-{slug}.md`, source code, tests, `ddd-03-test-report.md` | upstream |
| `simple-construction-bolt` | `Plan` -> `Implement` -> `Test` | `implementation-plan.md`, source code, `implementation-walkthrough.md`, tests, `test-walkthrough.md` | upstream |
| `spike-bolt` | `explore` -> `document` | `spike-exploration.md`, `spike-report.md` | upstream |
| `tdd-verified-construction-bolt` | `Plan` -> `Test` -> `Implement` -> `Verify` -> `Report` | `vc-01-plan.md`, `vc-02-test-plan.md`, `vc-03-implementation-notes.md`, `vc-04-verification-report.md` | project overlay |

- `ddd-construction-bolt`: stages `Domain Model` and `Technical Design` forbid reading or changing source code; before
  every stage the ADRs listed in `decision-index.md` are consulted; `Test` targets coverage above 80%.
- `simple-construction-bolt`: lightweight work (CLI commands, integrations, utilities, documentation).
- `spike-bolt`: time-boxed exploration without production code.
- `tdd-verified-construction-bolt`: test-first construction with deterministic gates and an independent review loop;
  described in [Verified construction loop](../verification/loop.md). It is a project overlay file that the sync
  tool never writes.

The upstream bolt types end every stage with a human checkpoint and never advance automatically. The checkpoint shows
a summary and the options `1 - Approve and continue` and `2 - Need changes (specify)`.

How a stage advances (`.specsmd/aidlc/skills/construction/bolt-start.md`):

1. Load `bolt.md` and verify that it is not complete.
2. Load the bolt type definition completely, then `unit-brief.md` and the context of `context-config.yaml`.
3. Determine the stage: `planned` starts the first stage, `in-progress` resumes `current_stage`, `blocked` asks how
   to resolve the blocker.
4. Before any work of a new bolt set `status: in-progress`, `started` and `current_stage`, and append
   `<bolt-id> started - Stage 1: <stage>` to the unit `construction-log.md` (created from
   `.specsmd/aidlc/templates/construction/construction-log-template.md` on the first bolt of the unit).
5. Execute the stage activities and write the stage artifacts.
6. Present the checkpoint and wait for approval.
7. Append `{name, completed, artifact}` to `stages_completed`, set `current_stage` to the next stage and append
   `stage-complete` to the construction log.
8. After the last stage run `node .specsmd/aidlc/scripts/bolt-complete.cjs <bolt-id>`; this step is a hard gate,
   bolt completion is never written by hand.

Bolts of an intent run in parallel through the coordinator loop `aidlc-run plan` -> `next` -> `start` -> `finish` ->
`cleanup`: each bolt runs in a worker on the `orca`, `subagent` or `session` backend, questions reach the coordinator
terminal only, and the autonomy level of the intent (`supervised`, `assisted`, `autonomous`) decides which decisions the
coordinator takes without the developer. The level is asked at intent creation and, for an intent that has no level of
its own (for example one written by hand), at the activation of the inception agent and of the construction agent. The
worker completes and commits the bolt record with `bolt-complete.cjs` in its own worktree; the coordinator integrates the
bolt with `aidlc-run finish`. See [Parallel bolt execution](../execution/guide.md) and
[Human interface](../execution/human-interface.md).

## 8. Operations

Operations deploys completed units with four approvals: build, staging deploy, production deploy, monitoring setup.
Skills: `navigator` (deployment status and options), `build`, `deploy`, `verify` (post-deployment health and
acceptance checks) and `monitor`. Operations owns `memory-bank/operations/` and optionally reads
`standards/system-architecture.md`.

## 9. Scripts

The scripts need `fs-extra` and `js-yaml`. They are declared in the root `package.json` and resolve from
`.specsmd/aidlc/scripts/` through `node_modules/` at the repository root after `npm ci`. Run them from the
repository root.

```sh
npm ci
node .specsmd/aidlc/scripts/bolt-complete.cjs indexer-core-chunking
node .specsmd/aidlc/scripts/artifact-validator.cjs
node .specsmd/aidlc/scripts/artifact-validator.cjs --json
node .specsmd/aidlc/scripts/status-integrity.cjs
node .specsmd/aidlc/scripts/status-integrity.cjs --fix
```

| Script | When | Behavior | Exit code |
|--------|------|----------|-----------|
| `bolt-complete.cjs <bolt-id> [--last-stage <stage>]` | Final step of `bolt-start` | Only a bolt with status `in-progress` is accepted. Sets the bolt to `complete` (`completed`, `current_stage: null`); sets every story of `stories` to `status: complete`, `implemented: true`; sets `unit-brief.md` to `complete` when all bolts of the unit are complete; sets `requirements.md` to `complete` when all units of the intent are complete. `--last-stage` is accepted but ignored (known upstream issue) | `1` on error |
| `artifact-validator.cjs [--json] [--fix]` | Manually, before a merge request | Checks folder and file naming, id-file name consistency, cross-references and timestamp format | `1` when errors are found |
| `status-integrity.cjs [--fix]` | Manually, before a merge request | Checks the status cascade bolt -> story -> unit -> intent; `--fix` corrects the statuses and appends the changes to `memory-bank/maintenance-log.md` | `1` when inconsistencies remain |

Expected unit status (`status-integrity.cjs`): `complete` when all bolts of the unit are complete, `in-progress` when
any bolt is in progress, otherwise `stories-defined`. Expected intent status: `complete` when all units are complete,
`construction` when any unit is in progress, otherwise `units-defined`.

## 10. Symbolic identifiers

Identifiers are kebab-case slugs, never ordinal numbers (`CLAUDE.md` section 4, patch `symbolic-ids`). This allows
creating intents, units and bolts independently in parallel branches without collisions.

| Artifact | Format | Example |
|----------|--------|---------|
| Intent | `{intent-slug}` | `rag-indexing` |
| Unit | `{unit-slug}` | `indexer-core` |
| Story | `{story-slug}.md` | `chunk-markdown-files.md` |
| Bolt | `{unit-slug}-{bolt-slug}` | `indexer-core-chunking` |

- `artifact-validator.cjs` checks intent, unit, story and bolt names with `^[a-z0-9]+(?:-[a-z0-9]+)*$`; legacy names
  such as `001-name` still match.
- Unit slugs are unique across the repository, because `bolt-complete.cjs` matches bolts to units by the unit slug
  only.
- Before creating an identifier, check that it is unused in `memory-bank/` and in every branch:

```sh
grep -rn "indexer-core-chunking" memory-bank/
git branch -a
git ls-tree -r --name-only dev memory-bank/bolts/
```

- Execution order is expressed by bolt dependencies (`requires_bolts`, `enables_bolts`), never by numbering.

## 11. Git workflow and branch naming

The repository follows Gitflow (`CLAUDE.md` section 3). Direct commits to `main` (releases) and `dev` (integration)
are forbidden; changes reach them only through merge requests.

| Branch | Created from | Name | Merged into |
|--------|--------------|------|-------------|
| Topic branch | `dev` (`main` for `hotfix`), or the branch already checked out | `<type>/<name>` | The target branch (`target_branch`, default `dev`); `release/*` and `hotfix/*` into `main` and `dev` |
| Bolt branch (isolated bolts only) | Topic branch, in its own worktree | `bolt/<bolt-id>` | Topic branch, one `--no-ff` merge commit with the trailers `Bolt:` and `Intent:` |

- `<type>` is one of `feature | fix | hotfix | release`; `<name>` is kebab-case, for example `feature/rag-indexer`.
- Inception, operations and session bolts are committed on the topic branch; there are no branches per stage. An isolated
  bolt (`aidlc-git bolt start --isolated`, or every bolt with `bolt_branches: always`) works on `bolt/<bolt-id>`.
- The target branch is merged into the topic branch with `aidlc-git sync`, only while no bolt of the intent is in a verify
  loop; a bolt branch never receives a merge of the topic or target branch.

See [Git workflow](../git/workflow.md) for the lifecycle, the sync policy and the conversion of old git blocks.

```sh
git switch dev
aidlc-git intent start --intent rag-indexing-87d7fac1 --type feature --name rag-indexer
aidlc-git bolt start indexer-core-chunking-87d7fac1 --isolated
```

```mermaid
flowchart LR
  I[inception and operations commits] --> T[topic branch]
  S[session bolt commits] --> T
  B[bolt/bolt-id, one merge commit] --> T
  D[target branch] -->|aidlc-git sync| T
  T -->|merge request| D
  D -->|release branch| M[main]
```

Commits follow Conventional Commits in English (`<type>(<scope>): <summary>`) with a technical body; a merge request
describes the diff per module, breaking changes and verification steps.

## 12. Configuration

| Setting | File | Effect |
|---------|------|--------|
| Bolt type of a unit | `unit-brief.md`, field `default_bolt_type` | Used by `bolt-plan` for new bolts of the unit |
| Bolt type of a bolt | `bolt.md`, field `type` | Selects the definition file loaded by `bolt-start` |
| Unit type | `unit-brief.md`, field `unit_type` | Fallback for the bolt type when `default_bolt_type` is absent |
| Naming, layout, ownership | `.specsmd/aidlc/memory-bank.yaml` | Patched file; changed only through a recorded patch |
| Phase context | `.specsmd/aidlc/context-config.yaml` | Standards files loaded per phase |
| Project rules | `CLAUDE.md` | Symbolic ids, branch naming, bolt type rule, bilingual documentation |
| Project standards | `memory-bank/standards/` | Tech stack, coding standards, architecture, data stack |

## 13. Usage example

From an empty intent to a completed bolt, on the topic branch `feature/rag-indexer`:

1. On the topic branch `feature/rag-indexer` (created by `aidlc-git intent start`) run `/specsmd-inception-agent`, create the
   intent `rag-indexing`, answer the questions (`CP1`), approve the requirements (`CP2`), review the generated units,
   stories and bolts (`CP3`) and confirm readiness (`CP4`). The inception artifacts are committed on the topic branch.
2. Start the first bolt. An isolated bolt gets its own branch and worktree from the topic branch:

```sh
aidlc-git bolt start indexer-core-chunking-87d7fac1 --isolated
cd <worktree printed by bolt start>
npm ci
```

```text
/specsmd-construction-agent --unit=indexer-core --bolt-id=indexer-core-chunking-87d7fac1
```

3. Approve each stage at its checkpoint. After the last stage `bolt-complete.cjs` runs:

```sh
node .specsmd/aidlc/scripts/bolt-complete.cjs indexer-core-chunking-87d7fac1
node .specsmd/aidlc/scripts/status-integrity.cjs
node .specsmd/aidlc/scripts/artifact-validator.cjs
```

4. The completion commit on `bolt/indexer-core-chunking-87d7fac1` is made by the script; the merge into
   `feature/rag-indexer` is made by the coordinator with `aidlc-run finish`. When all bolts are integrated and the documentation of the intent exists in `docs/en/` and `docs/ru/`, run
   `aidlc-git intent finish` and open a merge request from `feature/rag-indexer` into the target branch.

## 14. Operational notes and known limitations

- Never edit `.specsmd/aidlc/**`, `.claude/commands/specsmd-*.md` or `.claude/agents/specsmd-*.md` in place and never
  run the upstream installer; `aidlc-sync verify` detects such changes (see [Vendoring and upgrade](vendoring.md)).
- `bolt-complete.cjs` ignores `--last-stage`; the bolt must be `in-progress` when the script runs.
- `bolt-complete.cjs` and `status-integrity.cjs` match bolts to units by the unit slug only; unit slugs must be unique
  across intents.
- `bolt-plan.md` and `construction-agent.md` list only the upstream bolt types; the project bolt type is selected
  through `default_bolt_type` or `type`.
- The upstream dashboard and editor extension skip intent folders without a numeric prefix; they do not show the
  intents of this repository.
- An intent is complete only after its documentation exists in English and Russian (`CLAUDE.md` section 6).

## 15. Related documents

- [Vendoring and upgrade](vendoring.md)
- [Verified construction loop](../verification/loop.md)
- [Parallel bolt execution](../execution/guide.md)
- [Human interface and autonomy levels](../execution/human-interface.md)
- [Project rules](../../../CLAUDE.md)
