# System Architecture

## Overview
`clodus` is a deterministic capability layer (modular monolith in Go) exposed via MCP and CLI. Specialized agents
(verification, documentation, analytics) are declarative definitions that call `clodus` MCP tools and are
orchestrated by Orca IDE on top of AI-DLC (specs.md). Intelligence lives in agent definitions; Go provides
tools, data access and narrow LLM operations.

## Architecture Style
- **Modular monolith**, single binary `clodus`, modules under `internal/<feature>` composed with uber-go/fx.
- **Ports & adapters** per module: domain logic depends on interfaces declared in the consuming package;
  adapters implement them (Qdrant, mem0 REST, SQLite, LLM providers, filesystem).
- **Thin entry points**: `internal/cli` (cobra) and `internal/mcp` (MCP server) contain no domain logic.
- **TypeScript** (`integrations/specsmd/`) is the only specs.md-aware code.

## Agents and Orchestration
- Specialized agents and skills are declarative: `.claude/agents/`, `.specsmd/` (agent-specific directories).
- Agents consume `clodus` via MCP tools and resources; Orca IDE orchestrates agents and worktrees.
- LLM calls inside Go are limited to narrow operations via `Provider`: embeddings, summarization during
  indexing, template-based documentation generation. No agent loop in Go.

## API Design (MCP)
**Transports**
- `clodus serve --mcp` — stdio (default), one process per session, configured via repository `.mcp.json`.
- `clodus serve --mcp --http <addr>` — Streamable HTTP for shared team server; bearer token from env;
  binds `127.0.0.1` by default; TLS via reverse proxy.

**Tools**
- Named `<module>_<action>`: `rag_search`, `rag_index`, `memory_add`, `memory_search`, `wiki_read`,
  `wiki_write`, `context_build`, `verify_run`, `docs_generate`, `analytics_report`.
- Strict JSON Schema for input and output of every tool.
- Write tools (`*_write`, `*_add`, `rag_index`, ...) are not registered with `--read-only` or when disabled in config.

**Resources**
- Reference data exposed as MCP resources, not tools: wiki pages, standards, intents.

**CLI**
- Same capabilities as MCP tools, one cobra subcommand group per module; machine-readable output via `--json`.

## State Management
- Persistent semantic state: Qdrant (RAG, wiki index), mem0 (memory) — see `data-stack.md`.
- Source of truth for wiki: Markdown in `.clodus/wiki/` (git).
- Local state: `.clodus/state.db` (SQLite), disposable cache, rebuildable.
- No in-process global state; per-request state passed explicitly via `context.Context` and arguments.

## Caching Strategy
- Incremental indexing by content hash (stored in `state.db`): unchanged files are not re-embedded.
- Embedding results keyed by `(provider, model, content hash)`; cache invalidated on model change.
- No other caching layers until required by measured performance.

## Security Patterns
- **Path sandbox**: all filesystem operations restricted to the workspace root; paths canonicalized
  (`filepath.EvalSymlinks`); escaping the root and following symlinks outside it is denied.
  Can be disabled explicitly (`--no-path-sandbox` / `security.path_sandbox: false`); when disabled, a `warn`
  log entry is emitted at startup and the state is recorded in the audit log.
- **Indexing exclusions**: `.gitignore` and `.clodusignore` respected; built-in deny-list
  (`.env*`, `*.pem`, `*.key`, `id_*`, `secrets/`, etc.) always applied.
- **Secret redaction**: content passes a rule-based secret detector (gitleaks-style rules) before being sent to
  LLM, embedding providers or mem0; matches are masked.
- **Provider policy**: allow-list of providers in config; `local-only` mode forbids any external API.
- **Write access control**: write tools disabled via `--read-only` or config list.
- **Audit log**: `.clodus/audit.log` (JSON lines): timestamp, tool, arguments hash, result status;
  no content.
- **HTTP mode**: bearer token mandatory; localhost bind by default; TLS terminated by reverse proxy.
- **Supply chain**: `govulncheck` and `npm audit` in CI are planned, not implemented; SBOM and release signing (cosign) via GoReleaser are planned.
- **Secrets**: credentials only from env or OS keychain (see `tech-stack.md`).
