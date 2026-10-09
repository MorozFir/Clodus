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

## Repository layout

| Path | Content |
|------|---------|
| `.specsmd/aidlc/` | Materialized AI-DLC flow (never edited in place) and the project bolt type overlay |
| `third_party/specsmd/` | Pristine upstream copy, manifest `UPSTREAM.yaml` and the recorded patches |
| `integrations/specsmd/` | TypeScript package with the `aidlc-sync`, `aidlc-gate` and `aidlc-hook` commands |
| `.claude/` | Role definition files, shared knowledge files and hook wiring of the verified construction loop |
| `memory-bank/` | Project state of the methodology and `memory-bank/verification.yaml` |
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

## Contributing

- Git workflow: Gitflow with topic branches from `dev` and work branches per AI-DLC stage, as described in
  [AI-DLC methodology](docs/en/aidlc/methodology.md).
- Commits follow Conventional Commits in English.
- Documentation is bilingual: every page under `docs/en/` has a page with the same name and content under `docs/ru/`.
- Code comments are bilingual, English line first and Russian line second.
