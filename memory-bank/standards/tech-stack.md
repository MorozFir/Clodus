# Tech Stack

## Overview
Go is the primary language for all new tooling, shipped as a single binary that works both as a CLI and as an
MCP server. TypeScript is limited to components that integrate with specs.md. Semantic storage (Qdrant, mem0)
runs as self-hosted services via docker compose; local state is embedded SQLite. Model access goes through a
provider abstraction.

## Languages
- **Go** — all new tools: RAG, long-term memory, agent-wiki, documentation generation, verification, analytics.
- **TypeScript (Node.js)** — only components coupled with specs.md (specs.md is Node/TS).

Rationale: Go yields a single static binary with no runtime dependencies, good performance for indexing and
retrieval, simple cross-platform distribution. TypeScript is kept only where native integration with specs.md
is required, as a thin adapter layer.

## Framework
- **Go CLI**: `spf13/cobra` — subcommands per module.
- **MCP server**: `modelcontextprotocol/go-sdk`, exposed by the same binary (`serve --mcp`).
- **TypeScript**: plain Node.js modules integrating with specs.md; no web framework.

Rationale: one binary, two entry points — CLI for developers and CI, MCP for tool invocation from
Orca IDE and other MCP clients. Go modules do not depend on specs.md; integration goes through the TS adapter
or MCP.

## Authentication / Model Access
- No end-user authentication (local CLI).
- Model access via Go interface `Provider` with adapters:
  - Anthropic API
  - OpenAI-compatible APIs
  - Ollama / vLLM (local, closed-network deployments)
- Covers both LLM completion and embeddings.
- Credentials: environment variables or OS keychain only. Never stored in config files or repository.

## Infrastructure & Deployment
- **GoReleaser**: release binaries for linux / darwin / windows, amd64 / arm64.
- **Docker image**: publication alongside releases for future CI usage is planned, not implemented.
- **Services**: Qdrant + mem0 server, self-hosted via `deploy/compose.yaml` (local or shared team host).
- **Local state**: embedded SQLite (`.clodus/state.db`).
- See `data-stack.md`.

## Package Manager
- **Go**: Go modules.
- **TypeScript**: npm.

## Decision Relationships
- Qdrant and mem0 are external self-hosted services: `clodus` requires reachable endpoints for RAG and
  memory features; SQLite is CGO-free (`ncruces/go-sqlite3`) to keep GoReleaser cross-compilation simple.
- MCP mode decouples Go modules from specs.md; TS adapter is the only specs.md-aware code.
- `Provider` abstraction allows switching between external APIs and closed-network models without code changes.
