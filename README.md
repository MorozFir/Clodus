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
  red and green gates, a test lock, three parallel verifier roles, a refutation pass, a findings ledger and bounded
  fix rounds, driven by the `aidlc-gate` command and guarded by the `aidlc-hook` command.
- The project state of the methodology in `memory-bank/` (intents, units, stories, bolts, standards).
- The researcher: cited research over free sources, served as MCP tools and CLI commands of the `clodus` binary (see
  [Researcher](#researcher)).

## Repository layout

| Path | Content |
|------|---------|
| `.specsmd/aidlc/` | Materialized AI-DLC flow (never edited in place) and the project bolt type overlay |
| `third_party/specsmd/` | Pristine upstream copy, manifest `UPSTREAM.yaml` and the recorded patches |
| `integrations/specsmd/` | TypeScript package with the `aidlc-sync`, `aidlc-gate` and `aidlc-hook` commands |
| `.claude/` | Role definition files, shared knowledge files and hook wiring of the verified construction loop |
| `memory-bank/` | Project state of the methodology and `memory-bank/verification.yaml` |
| `cmd/clodus/`, `internal/` | The `clodus` binary: research gateway, installer, definition renderer |
| `agents/researcher/` | Canonical definition of the researcher |
| `deploy/`, `scripts/install.sh` | Self-hosted SearXNG compose file and the install script |
| `docs/en/`, `docs/ru/` | Documentation in English and Russian with identical content |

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
   `unit-brief.md`); start it in its work branch and follow the stages and checkpoints:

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

Install (needs Go; `--from-release` downloads a verified release archive instead) and register the clients:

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

AI-DLC base:

- [AI-DLC methodology](docs/en/aidlc/methodology.md): phases, memory bank, intents, units, stories, bolts, bolt types,
  checkpoints, scripts, symbolic identifiers, branch naming.
- [Vendoring and upgrade](docs/en/aidlc/vendoring.md): pinned upstream copy, patch set, `aidlc-sync` commands, upgrade
  procedure.

Verified construction loop:

- [Verified construction loop](docs/en/verification/loop.md): stages, loop phases, gates, test lock, findings ledger,
  termination, checkpoints, escalation, end-to-end example.
- [Verifier and worker roles](docs/en/verification/roles.md): responsibilities, inputs, outputs, tool restrictions,
  output formats, calibration.
- [Configuration reference](docs/en/verification/configuration.md): `memory-bank/verification.yaml`, bolt overrides,
  `aidlc-gate` commands and exit codes, hooks, troubleshooting.

Researcher:

- [Researcher](docs/en/research/README.md): purpose, pages, quick start, decision report summary.

## Contributing

- Git workflow: Gitflow with topic branches from `dev` and work branches per AI-DLC stage, as described in
  [AI-DLC methodology](docs/en/aidlc/methodology.md).
- Commits follow Conventional Commits in English.
- Documentation is bilingual: every page under `docs/en/` has a page with the same name and content under `docs/ru/`.
- Code comments are bilingual, English line first and Russian line second.
