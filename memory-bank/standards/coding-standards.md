# Coding Standards

## Overview
Strict, idiomatic Go and TypeScript. Local checks run through `make check` and `npm run check`; CI enforcement is planned, not implemented.
Dependency wiring via uber-go/fx. Repository rules from `CLAUDE.md` (bilingual comments, no agent mentions) apply.

## Code Formatting

**Go**: `gofumpt` + `goimports` (local prefix = module path).
**TypeScript**: `prettier` (default config).

**Enforcement**: format on save (recommended) and local formatting checks; a CI formatting check (`--check` / empty diff) is planned.

## Linting

**Go**: `golangci-lint`, config in `.golangci.yml`, strict.

Enabled linters (in addition to defaults):
- `govet`, `staticcheck`, `errcheck` — correctness
- `revive` — style, exported symbol docs
- `gosec` — security
- `gocritic` — code smells
- `errorlint` — correct `errors.Is/As` and `%w` usage
- `wrapcheck` — errors from external packages must be wrapped
- `bodyclose` — HTTP response bodies closed
- `misspell` — spelling

**TypeScript**: `tsconfig` `strict: true`; `eslint` with `typescript-eslint` `strict-type-checked`.

**Enforcement**: local `make lint` and `npm run lint -w integrations/specsmd`, zero warnings allowed; CI enforcement is planned. `//nolint` only with linter name and justification.

## Comments
- All comments and docstrings bilingual: English line first, Russian line second
  (`// EN: ...` / `// RU: ...`), per `CLAUDE.md`.
- Exported Go symbols must have doc comments (enforced by `revive`).
- No mentions of agents / AI tooling in comments.

## Naming Conventions

**Go**

| Element | Convention | Example |
|---------|------------|---------|
| Exported identifiers | PascalCase | `Indexer`, `NewStore` |
| Unexported identifiers | camelCase | `chunkSize`, `splitText` |
| Initialisms | consistent case | `HTTPClient`, `userID`, `mcpURL` |
| Interfaces | no `I` prefix; single-method → `-er` | `Embedder`, `Provider` |
| Packages | short, lowercase, single word; no `util`/`common`/`helpers` | `rag`, `docgen` |
| Files | snake_case | `chunk_splitter.go` |
| Tests | `*_test.go`, `TestXxx_Scenario` | `TestSplit_EmptyInput` |
| fx modules | `var Module = fx.Module("<pkg>", ...)` | `rag.Module` |

**TypeScript**

| Element | Convention | Example |
|---------|------------|---------|
| Variables / functions | camelCase | `loadIntent`, `boltId` |
| Types / interfaces / classes | PascalCase, no `I` prefix | `IntentRef` |
| Constants | UPPER_SNAKE | `DEFAULT_TIMEOUT_MS` |
| Files | kebab-case | `intent-reader.ts` |
| Tests | `*.test.ts` | `intent-reader.test.ts` |

**Common**
- Booleans: `is` / `has` / `can` prefixes (`isIndexed`, `hasEmbedding`).
- Collections: plural nouns (`chunks`, not `chunkList`).

## File Organization

**Pattern**: monorepo; Go module at root, feature-based packages under `internal/`; TS package separate.

```text
cmd/clodus/            # main: fx.New(...) composition only
internal/
  cli/                 # cobra commands (thin adapter)
  mcp/                 # MCP server, tool registration (thin adapter)
  rag/                 # indexing, chunking, retrieval
  memory/              # long-term memory
  wiki/                # agent-wiki
  docgen/              # documentation generation
  verify/              # verification
  analytics/           # analytics
  provider/            # Provider interface + adapters (anthropic, openai, ollama)
  config/              # configuration
pkg/                   # stable public API only, when needed
integrations/specsmd/  # TS package (npm), specs.md adapter
docs/en/  docs/ru/     # bilingual documentation (mirrored)
deploy/compose.yaml    # Qdrant + mem0 server
.clodus/wiki/          # agent-wiki (Markdown, versioned)
.clodus/state.db       # local state cache (git-ignored)
```

**Conventions**
- `cli` and `mcp` contain no domain logic; they call domain packages.
- Each domain package exports one `fx.Module`; `cmd/clodus` only composes modules.
- Dependencies are injected via constructors (`NewXxx(deps...) (*Xxx, error)`) registered with `fx.Provide`;
  no package-level mutable state, no `init()` side effects.
- Resource lifecycle (MCP server start/stop, store open/close) via `fx.Lifecycle` hooks.
- Interfaces are declared in the consuming package, not the implementing one.
- Go tests co-located (`*_test.go`); fixtures in `testdata/`.
- TS tests co-located (`*.test.ts`); no barrel `index.ts` except the package entry point.

## Testing Strategy

**Coverage Target**: ≥ 80% for `internal/`; CI coverage enforcement is planned. Local `make check` runs Go tests with `-race`.

| Type | Tool | When to Use |
|------|------|-------------|
| Unit (Go) | `testing` + `testify` (`require`/`assert`); `mockery` generation planned | Domain logic; table-driven tests |
| Unit (TS) | `vitest` | specs.md adapter logic |
| Integration | Go, build tag `integration` | Real embedded stores in `t.TempDir()`; deterministic fake `Provider`; `fx.ValidateApp` for module graphs |
| E2E | Go, built binary | CLI commands and MCP over stdio; golden files in `testdata/` |
| Live model | Go, build tag `live` | Real providers; manual / nightly only, never in regular CI |

**Conventions**
- Test naming: `TestUnit_Scenario`; subtests named by case.
- Structure: table-driven, arrange / act / assert; `require` for preconditions.
- Mocks: generation by `mockery` from interfaces is planned, not implemented; current tests use hand-written fakes and stubs.
- Golden files updated only via `-update` flag.
- Tests must be hermetic: no network, no global state, no dependency on execution order.

## Error Handling

**Pattern**: return errors (Go); typed `Error` classes with `cause` (TS).

- Wrap with context: `fmt.Errorf("index document %s: %w", id, err)`; lowercase, no trailing punctuation,
  no "failed to".
- Sentinel errors (`var ErrNotFound = errors.New("not found")`) in the domain package; typed errors when the
  caller needs data. Inspect only via `errors.Is` / `errors.As`.
- No `panic`, except impossible invariants at startup. fx startup errors are fatal.
- Handle-or-return: never both log and return the same error. Boundaries log.
- Boundary mapping:
  - CLI: human-readable message to stderr; exit code `1` = error, `2` = usage error.
  - MCP: tool result with `isError: true` or JSON-RPC error; no internal details (paths, stack, secrets).
- TS: `try/catch` only at boundaries.

## Security and Enforcement

- A restriction on an action is enforced by the program that performs the action. Example: `aidlc-gate` refuses the
  human-only commands under `AIDLC_ROLE=worker` and for subagents, whatever shell line carried the call.
- A guard that parses command text (the `aidlc-hook pre-tool-use` denylist over Bash lines) is a defense-in-depth
  layer. Bypasses that need deliberate obfuscation (variable indirection, encoding, `eval`) are documented limits of
  that layer, not fix-round findings, as long as the tool-level enforcement exists or is planned.
- A unit or bolt that introduces an access restriction plans the tool-level enforcement point in the same bolt; the
  text guard may ship with it but never alone.
- Until a tool-level enforcement point exists or is planned, a text-guard bypass stays a normal finding.

## Logging

**Tool**: `log/slog` (stdlib); TS — minimal stderr logger, no dependencies.
**Output**: always **stderr** (stdout is reserved for MCP stdio protocol and CLI output).
**Format**: text for CLI; JSON for `serve --mcp` and CI (`--log-format text|json`).

| Level | Usage |
|-------|-------|
| `debug` | Internal flow details for troubleshooting |
| `info` | Lifecycle events (server start/stop, index build complete) |
| `warn` | Recoverable issues, degraded behavior, retries |
| `error` | Operation failed at a boundary |

Defaults: `warn` for CLI, `info` for server. Override: `--log-level` or `CLODUS_LOG_LEVEL`.

**Rules**
- `*slog.Logger` injected via fx; no global loggers. fx events routed via `fx.WithLogger` + slog adapter.
- Structured attributes only (`slog.String("doc_id", id)`); no formatted message strings.
- Log messages in English.
- Always log: operation ids, sizes, counts, durations, error at boundary.
- Never log: API keys, tokens, prompts, model responses, document contents, PII.
