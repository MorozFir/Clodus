---
stage: plan
bolt: clodus-skeleton-foundation
created: 2026-10-09T12:45:00Z
---

# Plan - clodus-skeleton

## Objective

Deliver the Go module `github.com/MorozFir/clodus`, the `clodus` binary (cobra root, fx composition, `version`,
`serve --mcp`, `config --check`), the MCP stdio server with a tool registry, typed configuration with credential
resolution, the JSON-lines audit log and the migrated SQLite state store. Covers stories `go-module-scaffold`,
`mcp-stdio-server`, `config-and-credentials` and `audit-log-and-state` (FR-14).

## Criteria

### go-module-scaffold

- `go-module-scaffold#AC-1`: **Given** a clean clone with the Go version from tech-stack, **When** `make check` runs, **Then** `go vet`, `golangci-lint run` (zero issues) and `go test ./...` pass
- `go-module-scaffold#AC-2`: **Given** the built binary, **When** `clodus version --json` runs, **Then** it prints module version, commit and Go version as JSON and exits 0
- `go-module-scaffold#AC-3`: **Given** an fx module that provides a cobra command through the documented group tag, **When** the binary starts, **Then** the command is available under its group without edits to `cmd/clodus` or `internal/cli`
- `go-module-scaffold#AC-4`: **Given** an unknown subcommand, **When** it is invoked, **Then** the binary prints usage to stderr and exits with the usage exit code
- `go-module-scaffold#EC-1`: `go.mod` at root next to `package.json` -> both toolchains coexist; npm workspace ignores Go files

### mcp-stdio-server

- `mcp-stdio-server#AC-1`: **Given** a tool registered through the fx registry with input and output JSON Schemas, **When** a client calls `tools/list`, **Then** the tool is listed with both schemas
- `mcp-stdio-server#AC-2`: **Given** a call whose arguments violate the input schema, **When** it is handled, **Then** the result has `isError: true` with a validation message and no internal paths or stack traces
- `mcp-stdio-server#AC-3`: **Given** a handler that returns an internal error, **When** it is called, **Then** the result has `isError: true` with a generic message and the error is logged to stderr
- `mcp-stdio-server#AC-4`: **Given** `--read-only`, **When** the server starts, **Then** tools marked as write tools are not registered
- `mcp-stdio-server#EC-1`: client closes stdin -> server exits 0 after in-flight calls finish or time out
- `mcp-stdio-server#EC-2`: handler panics -> recovered, returned as `isError: true`

### config-and-credentials

- `config-and-credentials#AC-1`: **Given** `.clodus/config.yaml` with a module section, **When** the module requests its typed section, **Then** it receives decoded values with defaults applied and unknown keys rejected with the key path
- `config-and-credentials#AC-2`: **Given** a credential reference `name`, **When** env variable `CLODUS_<NAME>` is set, **Then** its value is returned without consulting the keychain
- `config-and-credentials#AC-3`: **Given** no env variable and a keychain entry for service `clodus`, account `name`, **When** resolved, **Then** the keychain value is returned
- `config-and-credentials#AC-4`: **Given** a config file containing a literal value in a field typed as credential, **When** loaded, **Then** loading fails with an error naming the field
- `config-and-credentials#EC-1`: keychain unavailable (headless Linux) -> resolution falls back to env only and reports `keychain-unavailable` in `--check` output

### audit-log-and-state

- `audit-log-and-state#AC-1`: **Given** an audit event, **When** it is written, **Then** `.clodus/audit.log` receives one JSON line with timestamp, tool, argument hash, status and no argument content
- `audit-log-and-state#AC-2`: **Given** a module that declares SQL migrations, **When** the state store opens, **Then** pending migrations apply once in order and are recorded with their version
- `audit-log-and-state#AC-3`: **Given** `state.db` is deleted, **When** clodus starts, **Then** it is recreated empty and the start succeeds
- `audit-log-and-state#AC-4`: **Given** two clodus processes, **When** both write state concurrently, **Then** both writes succeed (WAL mode, busy timeout)
- `audit-log-and-state#EC-1`: `.clodus/` not writable -> start fails with a message naming the path

## Scope

Profile: `go` (override in bolt frontmatter; `memory-bank/verification.yaml` default profile is `ts` because no
`go.mod` existed when it was written).

- `production_globs`: `cmd/**/*.go`, `internal/**/*.go`, `pkg/**/*.go` (profile defaults); plus the non-Go owned
  files `go.mod`, `go.sum`, `.golangci.yml`, `Makefile`, `.gitignore`, which the implementer writes in stage 3.
- `test_globs`: `**/*_test.go`, `**/testdata/**`, `**/testutil/**`, `**/testhelpers/**` (profile defaults).
- `stub_files` (compile targets for the tests; bodies return zero values or `ErrNotImplemented`):
  - `go.mod`, `go.sum` (module path, Go version, dependency pins; needed so tests compile)
  - `cmd/clodus/main.go`
  - `internal/app/app.go`
  - `internal/cli/cli.go`, `internal/cli/errors.go`, `internal/cli/version.go`, `internal/cli/config_cmd.go`,
    `internal/cli/serve.go`
  - `internal/mcp/registry.go`, `internal/mcp/server.go`
  - `internal/config/config.go`
  - `internal/secrets/secrets.go`
  - `internal/audit/audit.go`
  - `internal/state/state.go`
  - `Makefile`, `.golangci.yml` are NOT stubs: they are asserted by a content test and written in stage 3.
- Public interfaces touched (final signatures are fixed by the stubs; names below are the contract the test author
  starts from):
  - `app.Run(ctx, args []string, io app.IO, opts ...fx.Option) int` builds the fx graph, executes the cobra root,
    maps errors to exit codes (0 ok, 1 error, 2 usage). `app.Module` composes all modules; `cmd/clodus/main.go`
    only calls `app.Run`.
  - `cli.CommandsGroup = "clodus.commands"` (fx value-group name), `cli.AsCommand(ctor any) fx.Option`,
    `cli.Command{Group string; Cmd *cobra.Command}`. The root registers one cobra group per distinct `Group` and
    sets `GroupID` on the command. `cli.UsageError` is the typed error mapped to exit code 2.
  - `clodus version [--json]` prints `{"version","commit","go_version"}`; build info is taken from ldflags
    (`cli.Version`, `cli.Commit` set by `Makefile`) with `runtime/debug` fallback.
  - `clodus serve --mcp [--read-only]`; `clodus config --check [--json]`.
  - `mcp.Tool{Name, Description string; Input, Output json.RawMessage; Write bool; Handler func(ctx, args json.RawMessage) (any, error)}`;
    `mcp.AsTool(ctor any) fx.Option` (value group `mcp.ToolsGroup`); `mcp.NewServer(tools []mcp.Tool, opts mcp.Options{ReadOnly bool; Logger *slog.Logger}) *sdk.Server`;
    `mcp.Serve(ctx, srv, transport) error` returns nil when the client closes the transport.
  - `config.Load(path string) (*config.Config, error)`; `config.Section[T any](c *config.Config, name string, defaults T) (T, error)`;
    `config.Credential` (string type; YAML form `cred:<name>`, any other non-empty literal fails the load with the
    field key path).
  - `secrets.Resolver` with `secrets.New(lookupEnv func(string) (string, bool), kr secrets.Keyring) *secrets.Resolver`,
    `Resolve(ctx, name string) (string, error)`, `Check() secrets.Report`; interface
    `secrets.Keyring{ Get(service, account string) (string, error) }`; sentinels `secrets.ErrNotFound`,
    `secrets.ErrKeychainUnavailable`; env variable `CLODUS_<NAME>` with `-` mapped to `_`, upper-cased.
  - `audit.Logger` with `audit.Open(dir string) (*audit.Logger, error)`, `Write(ctx, audit.Event{Tool, ArgsHash, Status string}) error`,
    `audit.HashArgs(raw []byte) string` (hex SHA-256); line fields `ts`, `tool`, `args_hash`, `status`.
  - `state.Store` with `state.Open(ctx, dir string, migrations ...state.Migration) (*state.Store, error)`,
    `state.Migration{Module string; FS fs.FS}`, `(*Store).DB() *sql.DB`, `(*Store).Applied(ctx, module) ([]int64, error)`,
    `Close() error`. Driver `github.com/ncruces/go-sqlite3` (CGO-free), WAL, `busy_timeout`.
  - File formats: `.clodus/config.yaml`, `.clodus/audit.log` (JSON lines, mode 0600), `.clodus/state.db`.
- Decisions made in this plan:
  - Module path `github.com/MorozFir/clodus` (matches the `origin` remote).
  - Keychain library `github.com/zalando/go-keyring` behind `secrets.Keyring`; tests use a fake.
  - Config decoding `gopkg.in/yaml.v3` with a strict walk that reports the unknown key as a dotted path.
  - Migrations via `pressly/goose` v3 provider with one version table per module (`goose_db_version_<module>`),
    embedded `fs.FS`, per `data-stack.md`; `sqlc` is not introduced by this bolt (no queries yet).
  - JSON Schema validation of tool input with `github.com/google/jsonschema-go` (dependency of the MCP SDK).
  - Tool versions pinned in `Makefile`: `GOLANGCI_LINT_VERSION`, `GOFUMPT_VERSION`; `make check` = `go vet ./...`,
    `golangci-lint run`, `go test -race ./...`.

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `go-module-scaffold#AC-1` | `cmd/clodus/tooling_test.go` :: `TestTooling_MakefileCheckTarget`, `TestTooling_GolangciConfigEnablesStandardLinters` | content tests of `Makefile` and `.golangci.yml`; the end-to-end `make check` run is manual (see below) |
| `go-module-scaffold#AC-2` | `internal/cli/version_test.go` :: `TestVersion_JSON`; `cmd/clodus/e2e_test.go` :: `TestE2E_VersionJSON` | in-process and built binary |
| `go-module-scaffold#AC-3` | `internal/app/app_test.go` :: `TestRun_ContributedCommandAvailableUnderGroup` | fx module outside `cli` registers a command through `cli.AsCommand`; checked in `--help` group listing and by execution |
| `go-module-scaffold#AC-4` | `internal/app/app_test.go` :: `TestRun_UnknownSubcommandExitsWithUsageCode`; `cmd/clodus/e2e_test.go` :: `TestE2E_UnknownSubcommand` | stderr has usage, stdout empty, exit 2 |
| `go-module-scaffold#EC-1` | `cmd/clodus/tooling_test.go` :: `TestTooling_NpmWorkspaceDoesNotIncludeGo` | `package.json` workspaces list only `integrations/specsmd`; `go list ./...` does not fail with the root `vendor/` directory present |
| `mcp-stdio-server#AC-1` | `internal/mcp/server_test.go` :: `TestServer_ToolsListIncludesSchemas` | in-memory SDK client |
| `mcp-stdio-server#AC-2` | `internal/mcp/server_test.go` :: `TestServer_InvalidArgumentsReturnsValidationError` | message has no `/` path segments of the repo and no `goroutine` |
| `mcp-stdio-server#AC-3` | `internal/mcp/server_test.go` :: `TestServer_HandlerErrorIsGenericAndLogged` | log buffer receives the cause; result text does not |
| `mcp-stdio-server#AC-4` | `internal/mcp/server_test.go` :: `TestServer_ReadOnlyOmitsWriteTools` | |
| `mcp-stdio-server#EC-1` | `cmd/clodus/e2e_test.go` :: `TestE2E_ServeMCPExitsZeroOnStdinClose` | built binary, command transport, process exit code 0 |
| `mcp-stdio-server#EC-2` | `internal/mcp/server_test.go` :: `TestServer_HandlerPanicIsRecovered` | |
| `config-and-credentials#AC-1` | `internal/config/config_test.go` :: `TestSection_DecodesWithDefaults`, `TestSection_RejectsUnknownKeyWithPath` | |
| `config-and-credentials#AC-2` | `internal/secrets/secrets_test.go` :: `TestResolve_EnvWinsOverKeychain` | fake keyring asserts it is not called |
| `config-and-credentials#AC-3` | `internal/secrets/secrets_test.go` :: `TestResolve_FallsBackToKeychain` | service `clodus`, account = name |
| `config-and-credentials#AC-4` | `internal/config/config_test.go` :: `TestLoad_LiteralCredentialFails` | error names the field path |
| `config-and-credentials#EC-1` | `internal/secrets/secrets_test.go` :: `TestResolve_KeychainUnavailableFallsBackToEnv`, `TestCheck_ReportsKeychainUnavailable`; `internal/cli/config_cmd_test.go` :: `TestConfigCheck_ReportsKeychainUnavailable` | |
| `audit-log-and-state#AC-1` | `internal/audit/audit_test.go` :: `TestWrite_AppendsOneJSONLine`, `TestWrite_NoArgumentContent` | |
| `audit-log-and-state#AC-2` | `internal/state/state_test.go` :: `TestOpen_AppliesMigrationsOnceInOrder` | reopen applies nothing twice |
| `audit-log-and-state#AC-3` | `internal/state/state_test.go` :: `TestOpen_RecreatesDeletedDatabase` | |
| `audit-log-and-state#AC-4` | `internal/state/state_test.go` :: `TestOpen_ConcurrentWritersBothSucceed` | two stores on one file, parallel writers |
| `audit-log-and-state#EC-1` | `internal/state/state_test.go` :: `TestOpen_UnwritableDirNamesPath`, `internal/audit/audit_test.go` :: `TestOpen_UnwritableDirNamesPath` | the failure is arranged with a path whose parent is a regular file, so the test does not depend on file permissions or on running as root |
| `go-module-scaffold#AC-1` (end-to-end) | manual | `make check` is run by the orchestrator at stage 4 and recorded in the CP-C report; a test cannot invoke the toolchain that runs it |

## Properties

- `audit-log-and-state#AC-1`: For any tool name, argument bytes and status, `audit.Logger.Write` SHALL append exactly one line that parses as JSON and SHALL NOT contain any substring of the argument bytes longer than the hex digest.
- `audit-log-and-state#AC-2`: For any set of migrations applied twice in sequence, the recorded versions SHALL be identical after the first and the second open.
- `config-and-credentials#AC-2`: For any credential name, the env variable consulted SHALL be `CLODUS_` followed by the upper-cased name with `-` replaced by `_`.

## Security Surface

- Entry points: `clodus` CLI arguments and flags; `.clodus/config.yaml`; environment variables `CLODUS_*`; MCP
  `tools/call` arguments on stdio.
- Trust boundaries: MCP client -> tool arguments (JSON, validated against the declared input schema before the
  handler runs); config file -> typed sections (strict decode, credential literals rejected); OS keychain / env ->
  credential values.
- Sinks: `.clodus/audit.log` (append, hash only, no content); `.clodus/state.db` (SQL migrations from embedded
  `fs.FS`); stderr log (no credential values, no argument content); MCP error results (no internal paths or
  stack traces); keychain lookups (service `clodus`).

## Loop Overrides

| Key | Value | Reason |
|-----|-------|--------|
| `profile` | `go` | Bolt frontmatter override; `memory-bank/verification.yaml` default is `ts` until `go.mod` exists |
| `stub_files` | the 13 Go stub files listed under Scope | The gate reads `stub_files` only from the bolt `verification:` override at `init`; declared there after the first init was aborted and re-run |

## Prior Decisions

`memory-bank/standards/decision-index.md` does not exist; none. Standards that constrain this bolt:
`tech-stack.md` (cobra, go-sdk, ncruces/go-sqlite3, credentials only from env or keychain),
`coding-standards.md` (bilingual comments, `golangci-lint` strict, `fx.Module` per package, errors wrapped with
`%w`, exit codes 1/2, slog on stderr), `system-architecture.md` (thin `cli`/`mcp`, write tools skipped with
`--read-only`, audit log without content), `data-stack.md` (goose migrations, WAL SQLite).
