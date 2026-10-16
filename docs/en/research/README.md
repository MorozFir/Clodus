# Researcher

[Русский](../../ru/research/README.md)

## 1. Purpose

The researcher answers one research question at a time with findings that carry citations. It searches the working
directory first and goes to the web, library documentation, code hosting and scientific papers only for what the
repository does not answer. Every citation is checked against the pages that were actually fetched (or against the
files that were actually read) before the report is returned. The gateway behind it uses free sources only: self-hosted
SearXNG, public APIs and free tiers. No paid search service is called or configured.

The capability has three parts:

- the `research` gateway of the `clodus` binary: MCP tools `research_*` and the CLI group `clodus research ...`;
- the researcher definition in `agents/researcher/`, rendered into the form of each supported MCP client (Claude Code
  and Codex CLI);
- the installer: `scripts/install.sh` and `clodus setup`.

## 2. Pages

| Page | Content |
|------|---------|
| [Architecture](architecture.md) | Components, request flow, selected tools per source class, the papers gap |
| [Installation](installation.md) | `scripts/install.sh`, `clodus setup`, answers file, credentials, self-hosted SearXNG, client registration |
| [Tools and commands](tools.md) | Every MCP tool with its input and output schema, the CLI group, `clodus setup`, `clodus agent` |
| [Configuration](configuration.md) | Every key of the `research` and `security` sections of `.clodus/config.yaml` |
| [Usage](usage.md) | Examples in Claude Code and Codex CLI, report workflow, direct CLI use |
| [Operations](operations.md) | Rate limits and `research usage`, guard behavior, report validation, known limitations |
| [Extending](extending.md) | Adding a provider, rerunning the benchmark |

## 3. Quick start

```sh
scripts/install.sh                      # builds clodus from this checkout and runs `clodus setup`
clodus setup --check                    # reports the status of every component
```

Then ask a question through the registered client, for example in Claude Code:

```text
Use the researcher: which paper introduced the Transformer architecture, and what is its arXiv identifier?
```

## 4. Decision report

The choice of tools per source class comes from a benchmark of free candidates on 39 questions. The summary is in
[Architecture](architecture.md#4-selected-tools-per-source-class); the full report is
[search-tool-decision.md](../../../memory-bank/intents/researcher-agent/research/search-tool-decision.md).
