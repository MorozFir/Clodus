---
intent: researcher-agent
phase: inception
status: context-defined
updated: 2026-10-09T12:25:00Z
---

# researcher-agent - System Context

## System Overview

The intent adds a researcher agent and a `research` capability module to `clodus`. The agent is a declarative,
client-neutral definition rendered for Claude Code and Codex CLI. It researches internal sources with the client's
own file tools and external sources through `clodus` MCP tools. `clodus` routes each call to a search provider
per source class, applies the outbound guard, budget limits and audit logging, records fetched pages for citation
verification, and validates research reports. The provider set and routing order come from a benchmark spike.
An installation script selects the self-hosted web baseline and third-party providers.

## Context Diagram

```mermaid
flowchart LR
  dev([Developer]) -->|asks question| client[MCP client<br/>Claude Code / Codex CLI]
  agents([Inception / Construction agents]) -->|delegate research| client
  client -->|runs| ra[researcher agent<br/>rendered definition]
  ra -->|file tools: grep, read| repo[(Repository,<br/>memory-bank)]
  ra -->|MCP stdio: research_* tools| clodus[clodus serve --mcp]
  clodus --> guard[outbound guard<br/>secrets, code fragments]
  guard --> router[class router<br/>fallback, budget]
  router -->|HTTP| searx[[SearXNG<br/>self-hosted, optional]]
  router -->|HTTP| free[[Keyless providers<br/>GitHub, arXiv, OpenAlex, ...]]
  router -->|HTTP + key| paid[[Paid providers<br/>selected in setup]]
  router -->|MCP client| mcpx[[Third-party MCP<br/>docs servers]]
  clodus -->|read/write| state[(.clodus/state.db<br/>spend, fetch log)]
  clodus -->|append| audit[(.clodus/audit.log)]
  ra -->|optional save| research[(memory-bank/research/*.md)]
  inst[install script / clodus setup] -->|writes| cfg[(.clodus/config.yaml)]
  inst -->|stores| kc[(OS keychain)]
  inst -->|registers| client
  inst -->|docker compose| searx
  bench[search benchmark harness] -->|direct calls| searx & free & paid & mcpx
  bench -->|results| results[(intent research/)]
```

## Actors

- **Developer** (human): asks research questions, runs the installation script, reviews benchmark judgements.
- **AI-DLC agents** (system): Inception and Construction agents delegate external research to the researcher.
- **MCP client** (system): Claude Code or Codex CLI; hosts the agent and starts `clodus serve --mcp` over stdio.

## External Systems

- **SearXNG** (optional, self-hosted): web metasearch; outbound HTTP JSON API; started by `deploy/compose.yaml`.
- **Keyless providers**: GitHub REST/search (token optional), arXiv API, OpenAlex, Semantic Scholar, DeepWiki;
  outbound HTTP or MCP.
- **Paid / keyed providers**: candidates Tavily, Exa, Brave Search, Perplexity Sonar, Serper, Jina Reader,
  Firecrawl, Context7; outbound HTTP or MCP with an API key; enabled only when selected in setup and when the key
  resolves.
- **LLM judge** (benchmark only): scores answers against reference answers through the `Provider` abstraction or
  the developer's client session.
- **OS keychain**: credential storage.
- **Docker / docker compose**: runs SearXNG when selected.

## Data Flows

### Inbound
- Research question and options (classes, depth, save flag) from the developer or a calling agent.
- Search results and page content from providers: untrusted data; size-limited; HTML converted to text.
- Setup choices from the interactive prompt, flags or an answers file.

### Outbound
- Search queries and URLs to external providers, after the outbound guard; no repository code fragments or secrets.
- Research report to the caller; optional Markdown file in `memory-bank/research/`.
- Audit entries (tool, provider, argument hash, status, cost) without content.
- Client registrations: `.mcp.json` and `.claude/agents/researcher.md` for Claude Code; Codex config and
  instruction form for Codex CLI.

## Trust Boundaries

- Everything returned by providers and fetched pages is data, never instructions to the agent.
- Credentials cross only from env or keychain into provider adapters in memory.
- `local-only` mode closes the outbound boundary entirely.
