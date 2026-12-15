# Data Stack

## Overview
Semantic storage runs as self-hosted services: Qdrant for RAG and agent-wiki search, mem0 for long-term memory
(backed by the same Qdrant). Agent-wiki source of truth is Markdown in git. Local service state is a disposable
SQLite cache. All stores are accessed through domain interfaces.

## Databases

### Qdrant — RAG vector store
- Client: `github.com/qdrant/go-client` (gRPC).
- Hybrid retrieval: dense + sparse (BM25) vectors via Query API with fusion.
- Collections (separate per purpose): RAG corpus, agent-wiki index; mem0 uses its own collection on the same instance.
- Collection schema (vector size, distance, sparse config, payload indexes) declared in code and applied
  idempotently at startup (`ensureCollections`).

### mem0 — long-term memory
- Self-hosted mem0 OSS server, configured to use the shared Qdrant instance as its vector store.
- No official Go SDK: `internal/memory` contains a thin REST client for the mem0 server API.
- Memory scoping via mem0 identifiers (`user_id` / `agent_id` / `run_id`) mapped from project / intent / bolt context.

### Agent-wiki — Markdown in git
- Source of truth: Markdown files with YAML frontmatter in `.clodus/wiki/` (agent-specific directory, see `CLAUDE.md`).
- Versioning, review and branching via git.
- Indexed into a dedicated Qdrant collection for retrieval; index is derived and rebuildable.

### SQLite — local service state
- Driver: `github.com/ncruces/go-sqlite3` (CGO-free, WASM) via `database/sql`.
- File: `.clodus/state.db`, git-ignored, disposable cache (can be rebuilt).
- Contents: file hashes for incremental indexing, index state, sync cursors, analytics data.

## Database Client / Migrations
- **SQLite**: `sqlc` — SQL in `.sql` files, generated type-safe Go code over `database/sql`; no ORM.
  Generated code is committed; a CI freshness check (`sqlc diff` / regenerate + clean diff) is planned, not implemented.
- **Migrations**: `goose`, embedded via `embed.FS`, applied automatically at startup.
- **Qdrant**: official Go client; schema applied at startup.
- **mem0**: in-house REST client in `internal/memory`, behind `memory.Store` interface.

## Deployment
- `deploy/compose.yaml`: Qdrant + mem0 server (mem0 → Qdrant).
- Local: `docker compose -f deploy/compose.yaml up -d`.
- Team / organization: same images on a shared host; `clodus` connects via configured endpoints.
- Closed-network compatible together with Ollama / vLLM providers.

## Abstractions
- `rag.Store`, `memory.Store`, `wiki.Index`, state repositories are interfaces in consuming packages.
- Integration tests use real Qdrant / mem0 via containers (build tag `integration`); unit tests use mocks.
