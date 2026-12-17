---
stage: test
bolt: clodus-skeleton-foundation
created: 2026-10-09T13:30:00Z
---

# Test Plan - clodus-skeleton

## Summary

10 Go test files, 50 test functions (3 of them property tests), all in `*_test.go` next to the code under test, plus the
end-to-end and tooling tests in `cmd/clodus` (`TestMain` there only builds and removes the temporary binary directory). Tests are hermetic: `t.TempDir()`, `t.Chdir`, a fake keyring, in-memory
MCP transports, no network. The end-to-end tests build the binary once into a temporary directory and bound every
process with a context deadline. Property tests use a fixed `math/rand` seed (no extra dependency).

Stub files (compile targets, bodies return zero values or the package `ErrNotImplemented`): `cmd/clodus/main.go`,
`internal/app/app.go`, `internal/cli/{cli,errors,version,config_cmd,serve}.go`, `internal/mcp/{registry,server}.go`,
`internal/config/config.go`, `internal/secrets/secrets.go`, `internal/audit/audit.go`, `internal/state/state.go`, and
`go.mod` / `go.sum`. `Makefile` and `.golangci.yml` are not stubs; `cmd/clodus/tooling_test.go` fails on their absence.

## Tests

- `cmd/clodus/e2e_test.go` - built binary: `version --json` with injected ldflags, unknown subcommand, `serve --mcp`
  handshake and exit code 0 after stdin close (go-module-scaffold#AC-2, #AC-4; mcp-stdio-server#EC-1).
- `cmd/clodus/tooling_test.go` - content of `Makefile` (`make -n check`), `.golangci.yml`, npm workspace list and
  `go list ./...` with bare `GOFLAGS=` and absence of the root `vendor/` directory (go-module-scaffold#AC-1, #EC-1).
- `internal/app/app_test.go` - exit codes, usage on stderr, command contributed by an outside fx module under its
  group, the graph provides the root command (go-module-scaffold#AC-3, #AC-4).
- `internal/cli/version_test.go` - `version` and `version --json` in-process (go-module-scaffold#AC-2).
- `internal/cli/config_cmd_test.go` - `config --check` reports `keychain-unavailable` as text and JSON
  (config-and-credentials#EC-1).
- `internal/mcp/server_test.go` - `tools/list` schemas, input validation, generic and logged handler errors,
  read-only registration, panic recovery, `Serve` returning nil on client close (mcp-stdio-server#AC-1..AC-4, #EC-1, #EC-2).
- `internal/config/config_test.go` - typed sections with defaults, unknown keys by path, credential references and
  literal rejection, missing and malformed files (config-and-credentials#AC-1, #AC-4).
- `internal/secrets/secrets_test.go` - env first, keychain fallback, error classes, env variable name property, `Check`
  (config-and-credentials#AC-2, #AC-3, #EC-1).
- `internal/audit/audit_test.go` - one JSON line per event, hash only, mode 0600, concurrent writes, unwritable path,
  property (audit-log-and-state#AC-1, #EC-1).
- `internal/state/state_test.go` - ordered once-only migrations per module, deleted database recreated, concurrent
  writers (WAL, busy timeout), unwritable path, property (audit-log-and-state#AC-2..AC-4, #EC-1).

## Stubs

- `go.mod`, `go.sum` - module `github.com/MorozFir/clodus`, Go 1.27, pinned dependencies.
- `cmd/clodus/main.go` - calls `app.Run` and exits with its code (final form, no logic).
- `internal/app/app.go` - `IO`, `Module`, `Run` (returns 0).
- `internal/cli/*.go` - `CommandsGroup`, `Command`, `RootParams`, `Module`, `AsCommand` (empty option), `NewRoot`,
  `ExitOK/ExitError/ExitUsage`, `UsageError`, `Version`, `Commit`, `NewVersionCommand`, `NewConfigCommand`,
  `CredentialChecker`, `NewServeCommand`, `ServeParams`; command bodies return `ErrNotImplemented`.
- `internal/mcp/*.go` - `Tool`, `Options`, `ToolsGroup`, `AsTool`, `Module`, `NewServer` (empty SDK server), `Serve`
  (returns `ErrNotImplemented`).
- `internal/config/config.go` - `Config`, `Credential`, `Load`, `Section`, `Module` (return `ErrNotImplemented`).
- `internal/secrets/secrets.go` - `Keyring`, `Resolver`, `New`, `Resolve`, `Check`, `Report`, sentinels, status constants.
- `internal/audit/audit.go` - `Event`, `Logger`, `Open`, `Write`, `Close`, `HashArgs`.
- `internal/state/state.go` - `Migration`, `Store`, `Open`, `DB`, `Applied`, `Close`.

## Interface notes

Deviations from and additions to the contract in `vc-01-plan.md`, to be followed by the implementer:

1. `app.IO` is `struct{ In io.Reader; Out, Err io.Writer }`. `app.Run(ctx, args, io, opts...)`: `args` excludes the
   program name; `opts` are added to `app.Module` (tests add commands through `cli.AsCommand`). Tests run with the
   working directory set to an empty temporary directory, so `.clodus/` resolves there.
2. `cli.NewRoot(cli.RootParams) *cobra.Command`: `RootParams` carries the `group:"clodus.commands"` slice. `app.Module`
   must provide the root as `*cobra.Command` (checked with `fx.ValidateApp`). One cobra group per distinct
   `Command.Group`, the group title is the `Group` string as given (`"Extras"` is listed as `Extras`); an empty
   `Group` means a command without a group (core commands such as `version`).
3. `cli.AsCommand(ctor)`: `ctor` returns `cli.Command`; the result is annotated into `cli.CommandsGroup`.
   `mcp.AsTool(ctor)` is the same for `mcp.Tool` and `mcp.ToolsGroup`.
4. Exit codes: `cli.ExitOK=0`, `cli.ExitError=1`, `cli.ExitUsage=2`. `*cli.UsageError{Msg}` (also wrapped with `%w`),
   cobra unknown command and unknown flag map to 2; every other error to 1. Messages go to stderr; an unknown
   subcommand prints `Usage:` to stderr and nothing to stdout.
5. `cli.Version` and `cli.Commit` are plain `string` variables set by `-X github.com/MorozFir/clodus/internal/cli.Version=...`
   (and `.Commit`). `version --json` prints one JSON object with exactly `version`, `commit`, `go_version`, all
   non-empty (fallback via `runtime/debug`, `unknown` for a missing commit); `go_version` equals `runtime.Version()`.
   The Makefile must pass both flags (the test looks for `internal/cli.Version` and `internal/cli.Commit`).
6. `cli.NewConfigCommand(checker cli.CredentialChecker) cli.Command`; `CredentialChecker` is the interface
   `Check() secrets.Report` (declared in `cli`, implemented by `*secrets.Resolver`). `config --check` prints the report
   as text containing the status string, and with `--json` as one JSON object `{"keychain": "<status>"}`.
7. `cli.NewServeCommand(cli.ServeParams)` takes the tools group and the `*slog.Logger`; `serve --mcp` over stdio
   completes the MCP handshake (protocol `2025-06-18`, newline-delimited JSON-RPC) with no tools registered and exits 0
   when stdin closes. Logs go to stderr only.
8. `mcp.NewServer(tools, mcp.Options{ReadOnly, Logger})` returns `*sdk.Server` (go-sdk `mcp` package) that is usable
   with `srv.Connect` on any transport. Behavior fixed by the tests: `Tool.Input`/`Tool.Output` are listed as
   `inputSchema`/`outputSchema`; the arguments are validated against `Input` before the handler runs and a violation is a
   tool result with `isError: true`, a text naming the offending property and no path or stack text; a handler error
   gives `isError: true` with a generic text (the cause only in the `Logger` output); a handler panic is recovered into
   `isError: true` and the server keeps serving; with `ReadOnly` tools with `Write: true` are not registered.
   `mcp.Serve(ctx, srv, transport)` returns nil after the client closes the transport.
9. `config.Load(path)`: a missing file gives an empty `*Config` and no error; malformed YAML gives an error that
   contains the path. `config.Section(cfg, name, defaults)` decodes the section over `defaults` (fields that are absent
   keep the default, explicit `false`/`0` override it), returns `defaults` when the section is absent, and rejects unknown
   keys with the dotted path (`search.limits.bogus`). Section types use `yaml` struct tags.
10. `config.Credential` holds the reference name without the `cred:` prefix (`cred:anthropic-key` decodes to
    `Credential("anthropic-key")`). A literal value is rejected with an error that contains the dotted field path
    (`provider.api_key`) and not the value. Because only the section type tells which fields are credentials, the
    check may run in `Section` rather than in `Load`; `TestLoad_LiteralCredentialFails` accepts either.
11. `secrets.New(lookupEnv, kr)` accepts a nil `kr` (keychain unavailable). The env variable is `CLODUS_` plus the
    upper-cased name with `-` replaced by `_`; a set variable wins and the keyring is not called; otherwise the keyring
    is asked for service `clodus`, account equal to the name as given. Errors: nothing found (or keychain unavailable and
    no env) satisfies `errors.Is(err, secrets.ErrNotFound)` and names the reference; another keyring error is wrapped with
    `%w` and is not `ErrNotFound`; an empty name is an error whose text contains `empty`. `Check()` probes the keyring
    once: `secrets.ErrKeychainUnavailable` or a nil keyring gives `Report{Keychain: secrets.StatusKeychainUnavailable}`
    (`"keychain-unavailable"`), any other outcome including `ErrNotFound` gives `StatusKeychainAvailable`.
12. `audit.Open(dir)` creates `dir` when missing and `dir/audit.log` with mode 0600; failure names `dir`. A line has
    exactly the fields `ts` (RFC 3339), `tool`, `args_hash`, `status`. `Write` is safe for concurrent use and each call
    appends exactly one newline-terminated line. `Close()` is added to the contract.
13. `state.Open(ctx, dir, migrations...)` creates `dir` when missing and `dir/state.db`; failure names `dir` and, for a
    failing migration, the module name. Each `Migration.FS` holds goose files in its root (`00001_name.sql` with
    `-- +goose Up` / `-- +goose Down`). `Applied` returns the applied versions ascending and without the goose
    bootstrap version 0. The connection uses WAL (`PRAGMA journal_mode` = `wal`) and a positive `busy_timeout`.
14. Root `vendor/` (upstream sources for the specs.md integration, no `modules.txt`) makes every `go` command fail with
    "inconsistent vendoring" as soon as `go.mod` has requirements. `TestTooling_NpmWorkspaceDoesNotIncludeGo` runs
    `go list ./...` at the repository root with bare `GOFLAGS=` and requires success. Amended (see Extensions): the
    directory was relocated to `third_party/specsmd`, so the test now requires that root `vendor/` does not exist.
15. `golangci-lint` v2 layout is assumed for `.golangci.yml` (`linters.enable`, `formatters.enable`); the test accepts
    `gofumpt` and `goimports` in either list and requires the module path as the local prefix.

## Traceability

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "go-module-scaffold#AC-1":
    tests:
      - "cmd/clodus/tooling_test.go::TestTooling_MakefileCheckTarget"
      - "cmd/clodus/tooling_test.go::TestTooling_GolangciConfigEnablesStandardLinters"
    manual: "the end-to-end `make check` run (go vet, golangci-lint run, go test) cannot be started by a test inside the test run it checks; the orchestrator runs it at stage 4 and records it in the CP-C report. The Makefile and .golangci.yml content tests stay automated."
  "go-module-scaffold#AC-2":
    tests:
      - "internal/cli/version_test.go::TestVersion_JSON"
      - "internal/cli/version_test.go::TestVersion_PlainTextMentionsGoVersion"
      - "cmd/clodus/e2e_test.go::TestE2E_VersionJSON"
  "go-module-scaffold#AC-3":
    tests:
      - "internal/app/app_test.go::TestRun_ContributedCommandAvailableUnderGroup"
      - "internal/app/app_test.go::TestRun_CommandsOfDifferentGroupsAreListedSeparately"
      - "internal/app/app_test.go::TestModule_ProvidesRootCommand"
  "go-module-scaffold#AC-4":
    tests:
      - "internal/app/app_test.go::TestRun_UnknownSubcommandExitsWithUsageCode"
      - "internal/app/app_test.go::TestRun_ExitCodes"
      - "cmd/clodus/e2e_test.go::TestE2E_UnknownSubcommand"
  "go-module-scaffold#EC-1":
    tests:
      - "cmd/clodus/tooling_test.go::TestTooling_NpmWorkspaceDoesNotIncludeGo"
  "mcp-stdio-server#AC-1":
    tests:
      - "internal/mcp/server_test.go::TestServer_ToolsListIncludesSchemas"
  "mcp-stdio-server#AC-2":
    tests:
      - "internal/mcp/server_test.go::TestServer_InvalidArgumentsReturnsValidationError"
  "mcp-stdio-server#AC-3":
    tests:
      - "internal/mcp/server_test.go::TestServer_HandlerErrorIsGenericAndLogged"
  "mcp-stdio-server#AC-4":
    tests:
      - "internal/mcp/server_test.go::TestServer_ReadOnlyOmitsWriteTools"
  "mcp-stdio-server#EC-1":
    tests:
      - "cmd/clodus/e2e_test.go::TestE2E_ServeMCPExitsZeroOnStdinClose"
      - "internal/mcp/server_test.go::TestServe_ReturnsNilWhenClientCloses"
  "mcp-stdio-server#EC-2":
    tests:
      - "internal/mcp/server_test.go::TestServer_HandlerPanicIsRecovered"
  "config-and-credentials#AC-1":
    tests:
      - "internal/config/config_test.go::TestSection_DecodesWithDefaults"
      - "internal/config/config_test.go::TestSection_RejectsUnknownKeyWithPath"
      - "internal/config/config_test.go::TestLoad_MissingFileYieldsEmptyConfig"
      - "internal/config/config_test.go::TestLoad_MalformedYAMLNamesFile"
  "config-and-credentials#AC-2":
    tests:
      - "internal/secrets/secrets_test.go::TestResolve_EnvWinsOverKeychain"
      - "internal/secrets/secrets_test.go::TestResolve_PropertyEnvVariableName"
  "config-and-credentials#AC-3":
    tests:
      - "internal/secrets/secrets_test.go::TestResolve_FallsBackToKeychain"
      - "internal/secrets/secrets_test.go::TestResolve_NotFoundNamesReferenceOnly"
      - "internal/secrets/secrets_test.go::TestResolve_KeychainFailureIsWrapped"
      - "internal/secrets/secrets_test.go::TestResolve_EmptyNameFails"
  "config-and-credentials#AC-4":
    tests:
      - "internal/config/config_test.go::TestLoad_LiteralCredentialFails"
      - "internal/config/config_test.go::TestSection_DecodesCredentialReference"
  "config-and-credentials#EC-1":
    tests:
      - "internal/secrets/secrets_test.go::TestResolve_KeychainUnavailableFallsBackToEnv"
      - "internal/secrets/secrets_test.go::TestCheck_ReportsKeychainUnavailable"
      - "internal/cli/config_cmd_test.go::TestConfigCheck_ReportsKeychainUnavailable"
  "audit-log-and-state#AC-1":
    tests:
      - "internal/audit/audit_test.go::TestWrite_AppendsOneJSONLine"
      - "internal/audit/audit_test.go::TestWrite_NoArgumentContent"
      - "internal/audit/audit_test.go::TestWrite_FileMode0600"
      - "internal/audit/audit_test.go::TestWrite_ConcurrentWritesStayLineAtomic"
      - "internal/audit/audit_test.go::TestHashArgs_IsHexSHA256"
  "audit-log-and-state#AC-2":
    tests:
      - "internal/state/state_test.go::TestOpen_AppliesMigrationsOnceInOrder"
      - "internal/state/state_test.go::TestOpen_AppliesOnlyNewMigrationsOnReopen"
      - "internal/state/state_test.go::TestOpen_KeepsVersionsPerModule"
      - "internal/state/state_test.go::TestOpen_BrokenMigrationFailsNamingModule"
  "audit-log-and-state#AC-3":
    tests:
      - "internal/state/state_test.go::TestOpen_RecreatesDeletedDatabase"
      - "internal/state/state_test.go::TestOpen_CreatesMissingDirectory"
  "audit-log-and-state#AC-4":
    tests:
      - "internal/state/state_test.go::TestOpen_ConcurrentWritersBothSucceed"
  "audit-log-and-state#EC-1":
    tests:
      - "internal/state/state_test.go::TestOpen_UnwritableDirNamesPath"
      - "internal/audit/audit_test.go::TestOpen_UnwritableDirNamesPath"
properties:
  - { ref: "audit-log-and-state#AC-1", test: "internal/audit/audit_test.go::TestWrite_PropertyOneLineNoArgumentContent" }
  - { ref: "audit-log-and-state#AC-2", test: "internal/state/state_test.go::TestOpen_PropertyVersionsStableAcrossReopen" }
  - { ref: "config-and-credentials#AC-2", test: "internal/secrets/secrets_test.go::TestResolve_PropertyEnvVariableName" }
extensions:
  "c-adf982592a9a":
    epoch: 3
    tests:
      - "internal/app/startup_test.go::TestRun_GraphConstructionFailureExitsWithErrorCode"
      - "internal/app/startup_test.go::TestRun_StartHookFailureExitsWithErrorCode"
      - "internal/app/startup_test.go::TestRun_StopHookFailureIsReportedButKeepsCommandCode"
      - "internal/audit/lifecycle_test.go::TestModule_ProvidesLoggerInStateDirAndClosesOnStop"
      - "internal/audit/lifecycle_test.go::TestModule_UnusableDirFailsTheGraphNamingPath"
      - "internal/audit/lifecycle_test.go::TestOpen_LogPathIsDirectoryNamesPath"
      - "internal/audit/lifecycle_test.go::TestWrite_CancelledContextStillWrites"
      - "internal/audit/lifecycle_test.go::TestWrite_AfterCloseFails"
      - "internal/audit/lifecycle_test.go::TestClose_SecondCloseReportsError"
      - "internal/cli/errors_test.go::TestUsageError_ErrorReturnsMessage"
      - "internal/cli/errors_test.go::TestExitCode_MapsErrorsToProcessCodes"
      - "internal/cli/errors_test.go::TestIsUsage_ReportsInvocationErrorsOnly"
      - "internal/cli/errors_test.go::TestExitCodes_AreZeroOneTwo"
      - "internal/cli/root_test.go::TestNewRoot_WithoutArgumentsPrintsHelpAndSucceeds"
      - "internal/cli/root_test.go::TestNewRoot_UnknownArgumentIsUsageError"
      - "internal/cli/root_test.go::TestNewRoot_UnknownFlagIsUsageError"
      - "internal/cli/root_test.go::TestNewRoot_GroupsAreListedByTitleAndUngroupedStayPlain"
      - "internal/cli/root_test.go::TestNewRoot_SubcommandErrorsStaySilentForTheCaller"
      - "internal/cli/root_test.go::TestConfigCommand_WithoutCheckIsUsageError"
      - "internal/cli/root_test.go::TestConfigCommand_ReportsStatusAsTextAndJSON"
      - "internal/cli/root_test.go::TestConfigCommand_OutputFailureIsExitError"
      - "internal/cli/root_test.go::TestConfigCommand_ExtraArgumentIsUsageError"
      - "internal/cli/root_test.go::TestVersionCommand_OutputFailureIsExitError"
      - "internal/cli/serve_test.go::TestServeCommand_WithoutTransportFlagIsUsageError"
      - "internal/cli/serve_test.go::TestServeCommand_ReadOnlyAloneIsUsageError"
      - "internal/cli/serve_test.go::TestServeCommand_PositionalArgumentIsUsageError"
      - "internal/cli/serve_test.go::TestServeCommand_ListsRegisteredTools"
      - "internal/cli/serve_test.go::TestServeCommand_ReadOnlyOmitsWriteTools"
      - "internal/cli/serve_test.go::TestServeCommand_EmptyInputEndsWithoutError"
      - "internal/config/walk_test.go::TestSection_UnknownKeyPathsReachNestedStructures"
      - "internal/config/walk_test.go::TestSection_LiteralCredentialPathsReachNestedStructures"
      - "internal/config/walk_test.go::TestSection_AcceptsValidNestedStructures"
      - "internal/config/walk_test.go::TestSection_FieldWithoutTagUsesLowerCasedName"
      - "internal/config/walk_test.go::TestSection_FollowsAliasesAndMergeKeys"
      - "internal/config/walk_test.go::TestSection_AbsentNilAndNullSectionsGiveDefaults"
      - "internal/config/walk_test.go::TestSection_TypeMismatchIsInvalidSection"
      - "internal/config/walk_test.go::TestLoad_UnreadablePathNamesFile"
      - "internal/config/walk_test.go::TestLoad_EmptyFileYieldsEmptyConfig"
      - "internal/config/walk_test.go::TestCredential_DecodeRejectsLiteralWithLine"
      - "internal/mcp/registry_test.go::TestAsTool_CollectsConstructorsIntoToolsGroup"
      - "internal/mcp/registry_test.go::TestServer_ToolWithoutOutputSchemaIsListedWithoutOne"
      - "internal/mcp/registry_test.go::TestServer_SuccessCarriesStructuredAndTextForms"
      - "internal/mcp/registry_test.go::TestServer_UnencodableResultIsGenericError"
      - "internal/mcp/registry_test.go::TestServer_InvalidDefinitionsAreSkippedAndLogged"
      - "internal/mcp/registry_test.go::TestServer_NilLoggerIsAccepted"
      - "internal/mcp/registry_test.go::TestServe_TransportFailureIsReturned"
      - "internal/mcp/registry_test.go::TestServe_CancelledContextEndsWithoutError"
      - "internal/secrets/default_test.go::TestNew_NilEnvLookupMeansNothingInEnvironment"
      - "internal/secrets/default_test.go::TestNew_NilEnvAndNilKeyringFindsNothing"
      - "internal/secrets/default_test.go::TestResolve_CancelledContextFailsBeforeLookup"
      - "internal/secrets/default_test.go::TestResolve_OtherKeychainErrorIsNotReportedAsNotFound"
      - "internal/secrets/default_test.go::TestNewDefault_ReadsProcessEnvironment"
      - "internal/secrets/default_test.go::TestNewDefault_MissingCredentialIsNotFound"
      - "internal/secrets/default_test.go::TestNewDefault_CheckReportsKnownStatus"
      - "internal/secrets/default_test.go::TestCheck_NotFoundProbeMeansKeychainAvailable"
      - "internal/state/lifecycle_test.go::TestAsMigration_CollectsMigrationsAndStoreAppliesThem"
      - "internal/state/lifecycle_test.go::TestStore_NewWithoutMigrationsStillOpens"
      - "internal/state/lifecycle_test.go::TestStore_NewFailureIsReportedByTheGraph"
      - "internal/state/lifecycle_test.go::TestOpen_InvalidModuleNameIsRejected"
      - "internal/state/lifecycle_test.go::TestApplied_ModuleWithoutMigrationFilesIsEmpty"
      - "internal/state/lifecycle_test.go::TestApplied_UnknownModuleFails"
      - "internal/state/lifecycle_test.go::TestApplied_FailsAfterCloseNamingModule"
      - "internal/state/lifecycle_test.go::TestOpen_CancelledContextFails"
      - "internal/state/lifecycle_test.go::TestOpen_DirectoryPathBlockedByFileNamesPath"
  "f-1a3609573936":
    epoch: 5
    tests:
      - "internal/app/store_startup_test.go::TestRun_StartupRecreatesDeletedStateDatabase"
      - "internal/app/store_startup_test.go::TestRun_StartupCreatesAuditLogFile"
      - "internal/app/store_startup_test.go::TestRun_StartupFailsNamingStatePathWhenDatabaseCannotBeOpened"
      - "internal/app/store_startup_test.go::TestRun_StartupFailsNamingAuditPathWhenLogCannotBeOpened"
      - "internal/app/store_startup_test.go::TestRun_StartupFailsWhenStateDirectoryParentIsRegularFile"
  "f-177a1e396562":
    epoch: 5
    tests:
      - "internal/state/concurrent_open_test.go::TestOpen_ConcurrentFreshOpenAppliesMigrationsOnce"
  "f-6cc884678146":
    epoch: 5
    tests:
      - "internal/mcp/drain_test.go::TestServe_ReturnsWithinDrainBoundWhenHandlerIgnoresCancellation"
  "f-ef6d39e6ce89":
    epoch: 7
    tests:
      - "cmd/clodus/lint_pin_test.go::TestTooling_LintTargetUsesPinnedGolangciLintVersion"
      - "cmd/clodus/tools_target_test.go::TestTooling_ToolsTargetInstallsPinnedGolangciLint"
      - "cmd/clodus/tools_target_test.go::TestTooling_LintVersionAcceptsPrefixedAndUnprefixedOutput"
  "f-56ac788ae3aa":
    epoch: 5
    tests:
      - "cmd/clodus/lint_pin_test.go::TestTooling_CheckTargetUsesPinnedGolangciLintVersion"
  "f-b3bcf80c6475":
    epoch: 7
    tests:
      - "internal/secrets/ctx_env_test.go::TestResolve_BlockedKeychainReturnsWhenContextExpires"
      - "internal/secrets/check_bound_test.go::TestCheck_BlockedKeychainReturnsWithinBoundAsUnavailable"
  "f-2b73f15109cc":
    epoch: 9
    tests:
      - "internal/audit/symlink_test.go::TestOpen_SymlinkedLogIsRefusedAndTargetUntouched"
      - "internal/state/symlink_test.go::TestOpen_SymlinkedStateDirectoryIsRefusedAndTargetUntouched"
      - "internal/state/symlink_test.go::TestOpen_SymlinkedStateFileIsRefusedAndTargetUntouched/state.db-wal"
      - "internal/state/symlink_test.go::TestOpen_SymlinkedStateFileIsRefusedAndTargetUntouched/state.db-shm"
      - "internal/app/symlink_startup_test.go::TestRun_StartupRefusesSymlinkedStateDirectory"
```

## Properties

- `audit-log-and-state#AC-1`: every `Write` appends exactly one JSON line and never contains 65 consecutive bytes of the
  arguments - `internal/audit/audit_test.go::TestWrite_PropertyOneLineNoArgumentContent`; generator: 100 iterations,
  seed 20261009, tool and status from an alphabet with quotes, backslash, newline, tab and multi-byte runes, arguments
  of 80-199 random letters.
- `audit-log-and-state#AC-2`: for any migration set, the versions recorded after the first and the second open are the
  same and equal the sorted input versions - `internal/state/state_test.go::TestOpen_PropertyVersionsStableAcrossReopen`;
  generator: 20 iterations, seed 20261009, 1-6 migrations with distinct random versions in 1..60.
- `config-and-credentials#AC-2`: the env variable consulted for a credential name is `CLODUS_` + upper-cased name with
  `-` replaced by `_` - `internal/secrets/secrets_test.go::TestResolve_PropertyEnvVariableName`; generator: 200 names of
  1-20 characters from `[a-zA-Z0-9_-]`, seed 20261009.

## Manual Criteria

- `go-module-scaffold#AC-1` (end-to-end part): a clean-clone `make check` run (go vet, golangci-lint run with zero
  issues, go test) cannot be launched by a test inside the test run it is part of; checked by the orchestrator at
  stage 4 and recorded in the CP-C report. The content of `Makefile` and `.golangci.yml` is covered by automated tests.

## Extensions

Tests added in the verify loop, one entry per load-bearing finding.

Conflict `c-adf982592a9a` (resolved `test-wrong`, approved by the human): the green gate measured changed-line coverage of 0.6042 (342/566) against the threshold 0.80. 64 additive unit tests in 9 new files raise the in-process statement coverage of `cmd/...` and `internal/...` to about 0.93; no existing test file or test body is changed. The tests assert the documented behavior (exit codes 0/1/2, usage errors, sentinel errors, error texts naming paths and fields, no leaked credential values, panic and handler error masking, lifecycle close) of the criteria listed per file. Recorded under the conflict id in the `extensions` map with lock epoch 3.

- `c-adf982592a9a` (epoch 3): green-gate coverage shortfall
- `internal/app/startup_test.go` (3 tests; supports go-module-scaffold#AC-4): `TestRun_GraphConstructionFailureExitsWithErrorCode`, `TestRun_StartHookFailureExitsWithErrorCode`, `TestRun_StopHookFailureIsReportedButKeepsCommandCode`
- `internal/audit/lifecycle_test.go` (6 tests; supports audit-log-and-state#AC-1, #EC-1): `TestModule_ProvidesLoggerInStateDirAndClosesOnStop`, `TestModule_UnusableDirFailsTheGraphNamingPath`, `TestOpen_LogPathIsDirectoryNamesPath`, `TestWrite_CancelledContextStillWrites`, `TestWrite_AfterCloseFails`, `TestClose_SecondCloseReportsError`
- `internal/cli/errors_test.go` (4 tests; supports go-module-scaffold#AC-4): `TestUsageError_ErrorReturnsMessage`, `TestExitCode_MapsErrorsToProcessCodes`, `TestIsUsage_ReportsInvocationErrorsOnly`, `TestExitCodes_AreZeroOneTwo`
- `internal/cli/root_test.go` (10 tests; supports go-module-scaffold#AC-3, #AC-4; config-and-credentials#EC-1; mcp-stdio-server#AC-4): `TestNewRoot_WithoutArgumentsPrintsHelpAndSucceeds`, `TestNewRoot_UnknownArgumentIsUsageError`, `TestNewRoot_UnknownFlagIsUsageError`, `TestNewRoot_GroupsAreListedByTitleAndUngroupedStayPlain`, `TestNewRoot_SubcommandErrorsStaySilentForTheCaller`, `TestConfigCommand_WithoutCheckIsUsageError`, `TestConfigCommand_ReportsStatusAsTextAndJSON`, `TestConfigCommand_OutputFailureIsExitError`, `TestConfigCommand_ExtraArgumentIsUsageError`, `TestVersionCommand_OutputFailureIsExitError`
- `internal/cli/serve_test.go` (6 tests; supports mcp-stdio-server#AC-1, #AC-4, #EC-1; go-module-scaffold#AC-4): `TestServeCommand_WithoutTransportFlagIsUsageError`, `TestServeCommand_ReadOnlyAloneIsUsageError`, `TestServeCommand_PositionalArgumentIsUsageError`, `TestServeCommand_ListsRegisteredTools`, `TestServeCommand_ReadOnlyOmitsWriteTools`, `TestServeCommand_EmptyInputEndsWithoutError`
- `internal/config/walk_test.go` (10 tests; supports config-and-credentials#AC-1, #AC-4): `TestSection_UnknownKeyPathsReachNestedStructures`, `TestSection_LiteralCredentialPathsReachNestedStructures`, `TestSection_AcceptsValidNestedStructures`, `TestSection_FieldWithoutTagUsesLowerCasedName`, `TestSection_FollowsAliasesAndMergeKeys`, `TestSection_AbsentNilAndNullSectionsGiveDefaults`, `TestSection_TypeMismatchIsInvalidSection`, `TestLoad_UnreadablePathNamesFile`, `TestLoad_EmptyFileYieldsEmptyConfig`, `TestCredential_DecodeRejectsLiteralWithLine`
- `internal/mcp/registry_test.go` (8 tests; supports mcp-stdio-server#AC-1..AC-3, #EC-1): `TestAsTool_CollectsConstructorsIntoToolsGroup`, `TestServer_ToolWithoutOutputSchemaIsListedWithoutOne`, `TestServer_SuccessCarriesStructuredAndTextForms`, `TestServer_UnencodableResultIsGenericError`, `TestServer_InvalidDefinitionsAreSkippedAndLogged`, `TestServer_NilLoggerIsAccepted`, `TestServe_TransportFailureIsReturned`, `TestServe_CancelledContextEndsWithoutError`
- `internal/secrets/default_test.go` (8 tests; supports config-and-credentials#AC-2, #AC-3, #EC-1): `TestNew_NilEnvLookupMeansNothingInEnvironment`, `TestNew_NilEnvAndNilKeyringFindsNothing`, `TestResolve_CancelledContextFailsBeforeLookup`, `TestResolve_OtherKeychainErrorIsNotReportedAsNotFound`, `TestNewDefault_ReadsProcessEnvironment`, `TestNewDefault_MissingCredentialIsNotFound`, `TestNewDefault_CheckReportsKnownStatus`, `TestCheck_NotFoundProbeMeansKeychainAvailable`
- `internal/state/lifecycle_test.go` (9 tests; supports audit-log-and-state#AC-2, #AC-3, #EC-1): `TestAsMigration_CollectsMigrationsAndStoreAppliesThem`, `TestStore_NewWithoutMigrationsStillOpens`, `TestStore_NewFailureIsReportedByTheGraph`, `TestOpen_InvalidModuleNameIsRejected`, `TestApplied_ModuleWithoutMigrationFilesIsEmpty`, `TestApplied_UnknownModuleFails`, `TestApplied_FailsAfterCloseNamingModule`, `TestOpen_CancelledContextFails`, `TestOpen_DirectoryPathBlockedByFileNamesPath`

Amendments to locked tests:

- `cmd/clodus/tooling_test.go::TestTooling_NpmWorkspaceDoesNotIncludeGo` (conflict `c-d04b6a404628`, resolved
  `test-wrong`, approved by the human): removed the stale precondition that the root `vendor/` exists (it was relocated
  to `third_party/specsmd` by bolt `clodus-skeleton-vendor-relocation`); added an assertion that root `vendor/` does not
  exist. The `go list ./...` with bare `GOFLAGS=`, workspaces, module-path and package assertions are unchanged.

Fix round 2 (verification round 1, human-approved fix scope), lock epoch 5. New test files only; no existing test is changed.

- `f-1a3609573936` (epoch 5): startup never opens the state store and audit log (audit-log-and-state#AC-3, #EC-1) - `internal/app/store_startup_test.go::TestRun_StartupRecreatesDeletedStateDatabase`, `...::TestRun_StartupCreatesAuditLogFile`, `...::TestRun_StartupFailsNamingStatePathWhenDatabaseCannotBeOpened`, `...::TestRun_StartupFailsNamingAuditPathWhenLogCannotBeOpened`, `...::TestRun_StartupFailsWhenStateDirectoryParentIsRegularFile`
- `f-cc905d8f1860` (accepted duplicate of `f-1a3609573936`, not ledger-linked; its tests are linked under `f-1a3609573936`) - `internal/app/store_startup_test.go::TestRun_StartupRecreatesDeletedStateDatabase`, `...::TestRun_StartupCreatesAuditLogFile`
- `f-177a1e396562` (epoch 5): concurrent first open races on migrations (audit-log-and-state#AC-4) - `internal/state/concurrent_open_test.go::TestOpen_ConcurrentFreshOpenAppliesMigrationsOnce`
- `f-6cc884678146` (epoch 5; `f-aa3bd14b7ce3` is an accepted duplicate, not ledger-linked): unbounded shutdown drain (mcp-stdio-server#EC-1) - `internal/mcp/drain_test.go::TestServe_ReturnsWithinDrainBoundWhenHandlerIgnoresCancellation`
- `f-d2f13bd9adfc` (deferred; additive tests for a human-approved fix, not ledger-linked): empty `CLODUS_<NAME>` must fall through to the keychain (config-and-credentials#AC-2, #AC-3) - `internal/secrets/ctx_env_test.go::TestResolve_EmptyEnvironmentValueFallsThroughToKeychain`, `...::TestResolve_EmptyEnvironmentValueWithoutKeychainIsNotFound`
- `f-990b99e72e59` (deferred; additive test for a human-approved fix, not ledger-linked): audit `Write` drops the record on a canceled context (audit-log-and-state#AC-1) - `internal/audit/cancelled_write_test.go::TestWrite_CancelledContextStillAppendsRecord`. The contradicting locked test was amended (see Amendments).
- `f-ef6d39e6ce89` (epoch 5): `make lint` does not use the pinned version (go-module-scaffold#AC-1) - `cmd/clodus/lint_pin_test.go::TestTooling_LintTargetUsesPinnedGolangciLintVersion`
- `f-56ac788ae3aa` (epoch 5): `make check` does not use the pinned version (go-module-scaffold#AC-1) - `cmd/clodus/lint_pin_test.go::TestTooling_CheckTargetUsesPinnedGolangciLintVersion`
- `f-b3bcf80c6475` (epoch 5): keychain lookup ignores the context (config-and-credentials#AC-3) - `internal/secrets/ctx_env_test.go::TestResolve_BlockedKeychainReturnsWhenContextExpires`

Interface notes for the implementer (fix round 2):

- Startup must construct `*state.Store` and `*audit.Logger` (for example `fx.Invoke` in `app.Module`) so that `.clodus/state.db` and `.clodus/audit.log` exist after any command and an open failure gives exit code 1 with the path in stderr.
- `mcp.Serve` must return within a bounded drain after the transport closes even when a handler ignores cancellation. The test allows 3 seconds; use a drain timeout below that (for example `Options.DrainTimeout` / a documented default constant of at most 2 seconds). No new exported name is required by the test.
- `secrets.Keyring.Get` stays context-free; `Resolve` must run the lookup so that it returns `ctx.Err()` (wrapped, `errors.Is` works) once the context ends.
- Makefile `lint` and `check` must contain the `GOLANGCI_LINT_VERSION` value in the printed command. The locked `TestTooling_MakefileCheckTarget` expects the substring `golangci-lint run` in `make -n check`; `go run ...golangci-lint@$(GOLANGCI_LINT_VERSION) run` does not contain it, so use a form such as a version check line before `golangci-lint run` or amend that assertion.

Amendments (fix round 2):

- `internal/audit/lifecycle_test.go::TestWrite_CancelledContextWritesNothing` renamed to `TestWrite_CancelledContextStillWrites` (conflict `c-63eef5c86965`, resolved `test-wrong`, approved by the human): reason is the human-approved fix of `f-990b99e72e59`. The setup (already canceled context) is unchanged; the assertions now require no error and exactly one appended record instead of an empty log. The traceability entries of `c-adf982592a9a` use the new id.

Fix round 3 (human-approved fix scope), lock epoch 7. New test files only.

- `f-b3bcf80c6475` (epoch 7; load-bearing): `Resolver.Check` calls the keychain unbounded (config-and-credentials#AC-3) - `internal/secrets/check_bound_test.go::TestCheck_BlockedKeychainReturnsWithinBoundAsUnavailable`. Contract: `Check()` keeps its signature and returns `Report{Keychain: keychain-unavailable}` within an internal bound of at most 2 seconds (the test allows 3).
- `f-ef6d39e6ce89` (epoch 7; load-bearing): pinned golangci-lint (go-module-scaffold#AC-1) - `cmd/clodus/tools_target_test.go::TestTooling_ToolsTargetInstallsPinnedGolangciLint` (`make -n tools` prints `go install github.com/golangci/golangci-lint/v2/cmd/golangci-lint@<GOLANGCI_LINT_VERSION>`; `make -n check` still contains `golangci-lint run`), `...::TestTooling_LintVersionAcceptsPrefixedAndUnprefixedOutput` (`make lint-version` against a stub on PATH: unprefixed and `v`-prefixed pinned output succeed, other versions fail; the unprefixed and wrong-version subtests already pass and act as guards).
- `f-2b73f15109cc` (epoch 7): audit log opened and chmodded through a symlink (audit-log-and-state#AC-1) - `internal/audit/symlink_test.go::TestOpen_SymlinkedLogIsRefusedAndTargetUntouched`
- `f-67e1dd49587c` (deferred; additive tests for a human-approved fix, not ledger-linked, go-module-scaffold#AC-2): `internal/app/storage_free_test.go::TestRun_StorageFreeCommandsSucceedWhenStateDirectoryIsBlocked` (version, --help, help, completion bash, config --check succeed with a regular file `.clodus`; the `serve-still-fails-naming-path` subtest is a guard that already passes), `...::TestRun_StorageFreeCommandsDoNotCreateStateDirectory`. Both run with a resolver without keychain, so no test touches the OS keychain.

Known contradictions with locked tests (to be amended through the conflict channel at implementation time). With fix `f-67e1dd49587c`, `version` no longer opens storage, so these tests in `internal/app/store_startup_test.go`, which use `version` to prove startup opens storage, are affected: `TestRun_StartupRecreatesDeletedStateDatabase`, `TestRun_StartupCreatesAuditLogFile`, `TestRun_StartupFailsNamingStatePathWhenDatabaseCannotBeOpened`, `TestRun_StartupFailsNamingAuditPathWhenLogCannotBeOpened`, `TestRun_StartupFailsWhenStateDirectoryParentIsRegularFile`; they need a storage-using command (such as `serve --mcp`) instead of `version`. No existing test is affected by fixes (1), (2) and (4): the locked `TestTooling_MakefileCheckTarget` stays valid as long as `make -n check` contains `golangci-lint run`.

Amendments (fix round 3):

- `internal/app/store_startup_test.go`, five tests (`TestRun_StartupRecreatesDeletedStateDatabase`, `TestRun_StartupCreatesAuditLogFile`, `TestRun_StartupFailsNamingStatePathWhenDatabaseCannotBeOpened`, `TestRun_StartupFailsNamingAuditPathWhenLogCannotBeOpened`, `TestRun_StartupFailsWhenStateDirectoryParentIsRegularFile`), conflict `c-d65b0125a8e0`, resolved `test-wrong`, approved by the human: reason is the human-approved fix of `f-67e1dd49587c` (`version` no longer opens storage). The `version` probe is replaced by a test-registered command `probe` (no storage-free annotation, prints `clodus probe`) added through `cli.AsCommand` in `runIn`. Test names, ids and every assertion are unchanged, so the traceability ids stay the same. That `version` still succeeds with an unwritable `.clodus` is already covered by `internal/app/storage_free_test.go::TestRun_StorageFreeCommandsSucceedWhenStateDirectoryIsBlocked/version`.

Fix round 4 (human-approved, last), lock epoch 9. New test files only.

- `f-2b73f15109cc` (epoch 9; residual: path-sandbox rule of system-architecture.md for the rest of `.clodus`): `internal/state/symlink_test.go::TestOpen_SymlinkedStateDirectoryIsRefusedAndTargetUntouched`, `...::TestOpen_SymlinkedStateFileIsRefusedAndTargetUntouched/state.db-wal`, `...::TestOpen_SymlinkedStateFileIsRefusedAndTargetUntouched/state.db-shm`, `internal/app/symlink_startup_test.go::TestRun_StartupRefusesSymlinkedStateDirectory`. Guards that already pass and are not linked (symlinked `state.db` and `state.lock` are refused by the database driver): the `state.db` and `state.lock` subtests of `TestOpen_SymlinkedStateFileIsRefusedAndTargetUntouched` and `TestRun_StartupRefusesSymlinkedStateFile`; also guard `internal/app/symlink_startup_test.go::TestRun_StorageFreeVersionSucceedsWithSymlinkedStateDirectory` (version stays successful with a symlinked `.clodus`). Locked tests possibly affected: none; `internal/audit/symlink_test.go` stays valid.
