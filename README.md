# Clodus

[Русский](README.ru.md)

## Purpose

Clodus is a toolkit for enterprise software development built on the AI-DLC methodology of specs.md. Its scope covers
context enrichment, retrieval-augmented generation (RAG), long-term memory, a project wiki, documentation generation and
specialized roles for verification, documentation and analytics.

The repository currently provides:

- The AI-DLC flow of specs.md, vendored as a pinned upstream copy plus a recorded patch set, materialized into
  `.specsmd/aidlc/` and verified by the `aidlc-sync` command.
- The verified construction loop: the bolt type `tdd-verified-construction-bolt` with test-first stages, deterministic
  red and green gates under the shared test-run lock, a test lock, three parallel verifier roles, a refutation pass, a
  findings ledger, a single review round at the end of the bolt and at most one fix pass, driven by the `aidlc-gate`
  command and guarded by the `aidlc-hook` command.
- Model selection: a model and an effort level for every built-in AI-DLC stage and verification role, computed from
  abstract tiers, the complexity level of the bolt and three configuration layers (built-in catalogue, project rules,
  personal settings), with delegation of stages to Orca workers or native delegated runs and run records for cost
  reporting, driven by the `aidlc-models` command.
- The project state of the methodology in `memory-bank/` (intents, units, stories, bolts, standards).
- The researcher: cited research over free sources, served as MCP tools and CLI commands of the `clodus` binary (see
  [Researcher](#researcher)).

## Repository layout

| Path | Content |
|------|---------|
| `.specsmd/aidlc/` | Materialized AI-DLC flow (never edited in place), the project bolt type overlay and the built-in model catalogue `model-catalog.yaml` |
| `third_party/specsmd/` | Pristine upstream copy, manifest `UPSTREAM.yaml` and the recorded patches |
| `integrations/specsmd/` | TypeScript package with the `aidlc-sync`, `aidlc-gate`, `aidlc-hook`, `aidlc-git` and `aidlc-models` commands |
| `.claude/` | Role definition files, shared knowledge files and hook wiring of the verified construction loop |
| `memory-bank/` | Project state of the methodology, `memory-bank/verification.yaml` and the model rules `memory-bank/model-selection.yaml` (personal settings in the git-ignored `memory-bank/model-selection.local.yaml`) |
| `cmd/clodus/`, `internal/` | The `clodus` binary: research gateway, installer, definition renderer |
| `agents/researcher/` | Canonical definition of the researcher |
| `deploy/`, `scripts/install.sh` | Self-hosted SearXNG compose file and the install script |
| `docs/en/`, `docs/ru/` | Documentation in English and Russian with identical content |

## Installation

Requirements: `curl` and `sh`; docker only for `--searxng`.

```sh
curl -fsSL https://raw.githubusercontent.com/MorozFir/Clodus/main/scripts/bootstrap.sh | sh
```

Run it inside the project repository. `scripts/bootstrap.sh` installs what is missing (git, Node.js, Go), clones the
repository into `~/.local/share/clodus/src`, builds it and runs `clodus install --from-source --yes` in the current
directory; options after `sh -s --` are passed to `clodus install`. The installer commands are then available as
`clodus-installer` (`clodus-installer doctor`). Once the package is published to npm the same installation runs as
`npx clodus install`.

The command installs the `aidlc-*` tools, the `clodus` binary and the MCP registrations on the machine (system scope)
and then writes the toolkit files into the current git repository (project scope). Check, upgrade and remove with
`clodus doctor`, `clodus upgrade` and `clodus uninstall`. On the first run of the `/specsmd-master-agent` command the
project and the personal settings are set up; a clone of an initialized project gets only the personal questions.

Guides: [Installation](docs/en/install/README.md), [Settings and first run](docs/en/install/settings.md),
[Doctor](docs/en/install/doctor.md).

## Quick start

Requirements: Node.js `>=20.19`, git `>=2.40`.

1. Install the dependencies and build the commands (the root `prepare` script builds `integrations/specsmd/dist/`):

```sh
npm ci
```

2. Verify that the materialized flow equals the pinned upstream copy plus the recorded patches, and run the checks:

```sh
integrations/specsmd/bin/aidlc-sync verify
npm run check
```

3. Start a verified bolt. A bolt planned for a unit that produces source code has
   `type: tdd-verified-construction-bolt` in its `bolt.md` (or inherits it from `default_bolt_type` in
   `unit-brief.md`); start it and follow the stages and checkpoints:

```text
/specsmd-construction-agent --unit=indexer-core --bolt-id=indexer-core-chunking
```

```sh
integrations/specsmd/bin/aidlc-gate status --bolt indexer-core-chunking --json
```

## Researcher

The researcher answers a research question with findings that carry citations. It searches the working directory first
and uses the web, library documentation, code hosting and scientific papers only for what the repository does not answer.
Every citation is verified against the pages that were fetched or the files that were read. It uses free sources only:
self-hosted SearXNG (local-only by default), arXiv, DeepWiki, the Context7 free tier and GitHub search with an optional
token. It is served as the MCP tools `research_*` and the CLI commands `clodus research ...`, and registered in Claude
Code and Codex CLI.

`npx clodus install` installs the `clodus` binary and registers the clients (see [Installation](#installation)). The
script below is the standalone alternative (needs Go; `--from-release` downloads a verified release archive instead):

```sh
scripts/install.sh --clients claude --searxng managed --providers arxiv,deepwiki,context7,github-search --yes
clodus setup --check
```

Without arguments the script asks the questions interactively. Known limitation: paper questions that search cannot
answer are reported as `unknown`; the Codex CLI end-to-end run is pending.

Documentation: [Researcher](docs/en/research/README.md), [Architecture](docs/en/research/architecture.md),
[Installation](docs/en/research/installation.md), [Tools and commands](docs/en/research/tools.md),
[Configuration](docs/en/research/configuration.md), [Usage](docs/en/research/usage.md),
[Operations](docs/en/research/operations.md), [Extending](docs/en/research/extending.md).

## Documentation

Installation:

- [Installation](docs/en/install/README.md): prerequisites, `clodus install` scopes, options, exit codes, upgrade,
  uninstall, limitations.
- [Settings and first run](docs/en/install/settings.md): project and personal settings, key table, first run.
- [Doctor](docs/en/install/doctor.md): checks, `--fix`, exit codes.

AI-DLC base:

- [AI-DLC methodology](docs/en/aidlc/methodology.md): phases, memory bank, intents, units, stories, bolts, bolt types,
  checkpoints, scripts, symbolic identifiers, branch naming.
- [Vendoring and upgrade](docs/en/aidlc/vendoring.md): pinned upstream copy, patch set, `aidlc-sync` commands, upgrade
  procedure.

Git workflow:

- [Git workflow](docs/en/git/workflow.md): lifecycle of an intent, ids and branch names, worktree providers, integration, sync,
  conversion of old git blocks, release, hotfix, publish.
- [Command reference](docs/en/git/cli.md): `aidlc-git` commands, options and exit codes.
- [Configuration](docs/en/git/configuration.md): `memory-bank/git.yaml`, commit rules, `config init`.
- [Guard rules and repository hooks](docs/en/git/hooks.md): Bash guard, git hooks, installation, troubleshooting, conflicts.

Verified construction loop:

- [Verified construction loop](docs/en/verification/loop.md): stages, loop phases, gates, test lock, findings ledger,
  termination, checkpoints, escalation, end-to-end example.
- [Verifier and worker roles](docs/en/verification/roles.md): responsibilities, inputs, outputs, tool restrictions,
  output formats, calibration.
- [Configuration reference](docs/en/verification/configuration.md): `memory-bank/verification.yaml`, bolt overrides,
  `aidlc-gate` commands and exit codes, hooks, troubleshooting.

Researcher:

- [Researcher](docs/en/research/README.md): purpose, pages, quick start, decision report summary.

Model selection:

- [Model selection](docs/en/model-selection/guide.md): tiers, effort, client profiles, stage catalogue, layers and
  precedence, constraints, unavailable models, complexity rubric, model discovery, delegation with and without Orca, run
  records, troubleshooting.
- [Configuration reference](docs/en/model-selection/configuration.md): every key of the catalogue, the project rules
  and the personal settings, bolt files, `aidlc-models` commands and exit codes, hooks.
- [Cost and quality measurement](docs/en/model-selection/measurement.md): reference bolts, all-`deep` and default
  assignments, worktree setup, report, thresholds.
- [Free model routing](docs/en/model-selection/free-routing.md): configuration keys, routing rule, excluded stages,
  fallback, cooldown, report fields, discovery, data handling.

Parallel execution:

- [Parallel bolt execution](docs/en/execution/guide.md): backends `orca`, `subagent`, `session`, selection order,
  coordinator loop, order of completion and `finish`, run status after integration, named failure causes, limits,
  permission profile, resume.
- [Human interface and autonomy levels](docs/en/execution/human-interface.md): questions in the coordinator terminal,
  delivery of answers, event log, levels `supervised`, `assisted`, `autonomous` and where the level is asked, decision
  record, worker guards.
- [Execution configuration](docs/en/execution/configuration.md): `memory-bank/execution.yaml`,
  `memory-bank/autonomy.yaml`, intent and personal keys, `aidlc-run` options and exit codes.
- [Process metrics](docs/en/metrics/guide.md): `aidlc-metrics intent`, `range`, `report`, metric list, question
  latency, baseline report.

Guards:

- [Harness guards](docs/en/guards.md): index of the guards, `make audit`, pinned image, dependency review, accepted limits.
- [Cost visibility](docs/en/cost-visibility.md): per-bolt cost warning, cache accounting.
- [Approval binding](docs/en/approval-binding.md): approvals and answers bound to the SHA-256 of the reviewed file.

## Git workflow

Every git operation of the AI-DLC lifecycle runs through the `aidlc-git` command and stays within the Gitflow rules of the
project: `main` and `dev` change only through an MR/PR, and a topic branch `<type>/<name>` holds one intent. The topic
branch is the branch checked out in the terminal of the developer (`aidlc-git intent start` adopts it or creates it from a
protected branch) and is delivered to the target branch (`target_branch`, default `dev`). Inception, operations and session
bolts are committed on the topic branch; an isolated bolt works on `bolt/<bolt-id>` in its own worktree and returns with one
`--no-ff` merge commit that carries the trailers `Bolt:` and `Intent:`. `aidlc-git sync` merges the target branch into the
topic branch while no verify loop of the intent is active. Push, MR/PR creation and merge into the target branch are
done by the developer with `aidlc-git publish --confirm` and `aidlc-git pr merge --confirm`, or by the main session of
an intent at level `autonomous` for an allowed target; release, hotfix and targets in `main` stay human-only. `pr merge`
checks the head commit, the passing local suite result, mergeability and the CI gate (`merge_request.require_ci`,
`merge_request.ci_wait_ms`). The MR/PR body written by `aidlc-git intent finish` is kept within
`merge_request.body_max_length` (default 65536 characters) by condensing the per-file lists.

Id format: an intent id is `<intent-slug>-<hash>` with 8 lowercase hex characters (`rag-indexing-87d7fac1`), a bolt id is
`<unit-slug>-<bolt-slug>-<intent-hash>`, units and stories are plain slugs. A bolt branch is named `bolt/<bolt-id>`.

Worktrees are created through Orca when its runtime is reachable (the branch is renamed to the required name after the create)
and through `git worktree add` otherwise. Repository git hooks that apply the same rules are installed explicitly with
`aidlc-git hooks install`.

```sh
integrations/specsmd/bin/aidlc-git id new --kind intent --slug rag-indexing
integrations/specsmd/bin/aidlc-git intent start --intent rag-indexing-87d7fac1 --type feature --name rag-indexer
integrations/specsmd/bin/aidlc-git bolt start indexer-core-chunking-87d7fac1 --isolated
integrations/specsmd/bin/aidlc-git status --intent rag-indexing-87d7fac1
```

Guides: [Git workflow](docs/en/git/workflow.md), [Command reference](docs/en/git/cli.md),
[Configuration](docs/en/git/configuration.md), [Guard rules and repository hooks](docs/en/git/hooks.md). Conversion of old git blocks:
[Git workflow](docs/en/git/workflow.md), section 8.

## Model selection

Every built-in AI-DLC stage and verification role gets a tier (`fast`, `standard`, `deep`) and an effort level (`low`,
`medium`, `high`, `max`) from the built-in catalogue, overridden by the project rules `memory-bank/model-selection.yaml`
and by the personal settings `memory-bank/model-selection.local.yaml` (git-ignored); the project may set constraints
that personal settings cannot bypass. The tier of most construction stages follows the complexity level of the bolt,
computed by a rubric at bolt planning. Concrete models are not part of the toolkit: they are discovered per client when
AI-DLC is initialized. A developer marks the models they cannot use, and the resolution falls back to another tier or
refuses explicitly.

At bolt start the assignment is frozen; each delegated stage runs on an Orca worker when Orca is reachable and as a
native delegated run of the client otherwise, and interactive stages stay in the main session. Every delegation is
recorded with its usage for the cost and quality report.

```sh
integrations/specsmd/bin/aidlc-models discover --client claude-code --candidates candidates-claude-code.yaml
integrations/specsmd/bin/aidlc-models doctor
integrations/specsmd/bin/aidlc-models resolve --stage verify.implementer --bolt indexer-core-chunking-87d7fac1
```

Guides: [Model selection](docs/en/model-selection/guide.md),
[Configuration reference](docs/en/model-selection/configuration.md),
[Cost and quality measurement](docs/en/model-selection/measurement.md).

## Contributing

- Git workflow: Gitflow with topic branches from `dev` and `bolt/<bolt-id>` branches for isolated bolts, as described in
  [Git workflow](docs/en/git/workflow.md) and [AI-DLC methodology](docs/en/aidlc/methodology.md).
- Commits follow Conventional Commits in English.
- Documentation is bilingual: every page under `docs/en/` has a page with the same name and content under `docs/ru/`.
- Code comments are bilingual, English line first and Russian line second.
