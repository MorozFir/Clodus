---
stage: plan
bolt: research-installer-setup
created: 2026-10-16T12:10:00Z
---

# Plan - research-installer

## Objective

Deliver `scripts/install.sh` (bootstrap), the `clodus setup` command (`internal/setup`: interactive and non-interactive
setup, SearXNG selection through `deploy/compose.yaml`, free provider selection and credentials, registration in Claude
Code and Codex CLI, rerunnable apply and `--check`), and the two carry-over items of the coordinator brief: the SearXNG
settings and `backends.Module` in the application graph, and the stricter SearXNG health probe. Covers stories
`install-script-bootstrap`, `self-hosted-services-selection`, `free-provider-selection`, `client-registration`,
`non-interactive-setup`. Scope of the first release (developer decisions 2026-10-10/11): SearXNG is the only self-hosted
service; free providers only (arXiv, DeepWiki, Context7 with a free key, GitHub search with an optional token); no
Semantic Scholar, no paid service; clients Claude Code and Codex CLI.

## Criteria

### install-script-bootstrap

- `install-script-bootstrap#AC-1`: **Given** Linux or macOS with Go installed, **When** `scripts/install.sh` runs, **Then** it builds and installs `clodus` into a documented bin directory and runs `clodus setup` passing through its arguments
- `install-script-bootstrap#AC-2`: **Given** a release binary is available for the platform, **When** `--from-release` is used, **Then** the binary is downloaded and its checksum verified before installation
- `install-script-bootstrap#AC-3`: **Given** a missing prerequisite, **When** the script runs, **Then** it stops with a message naming the prerequisite and exit code non-zero
- Edge cases: `none` (the story says "Covered by the acceptance criteria")

### self-hosted-services-selection

- `self-hosted-services-selection#AC-1`: **Given** selected services, **When** applied, **Then** each is defined in `deploy/compose.yaml` under its own profile, started with docker compose, health-checked, and its class or the fetch backend routes to it
- `self-hosted-services-selection#AC-2`: **Given** no service selected, **When** applied, **Then** nothing is started and the corresponding config entries stay disabled
- `self-hosted-services-selection#AC-3`: **Given** Docker is absent and a service is chosen, **When** applied, **Then** setup reports the missing prerequisite and leaves config unchanged
- `self-hosted-services-selection#AC-4`: **Given** an existing instance URL, **When** entered instead of self-hosting, **Then** config points to it after a health check
- Edge cases: `none`

### free-provider-selection

- `free-provider-selection#AC-1`: **Given** the provider registry, **When** setup lists providers, **Then** each shows class, keyless or free-key, published rate limit and benchmark summary from the decision report
- `free-provider-selection#AC-2`: **Given** selected providers, **When** applied, **Then** config `research.providers` and per-class order contain exactly them plus self-hosted services; unselected stay disabled
- `free-provider-selection#AC-3`: **Given** a free-key provider selected, **When** a key is entered, **Then** it is stored in the OS keychain, or, if unavailable, the env variable name to set is printed; the key is never written to a file; GitHub can reuse `gh auth token`
- `free-provider-selection#AC-4`: **Given** selected providers, **When** applied, **Then** their default rate limits are written to config
- Edge cases: `none`

### client-registration

- `client-registration#AC-1`: **Given** Claude Code selected, **When** applied, **Then** `.mcp.json` contains the `clodus` stdio server entry and `.claude/agents/researcher.md` is rendered; existing entries are preserved
- `client-registration#AC-2`: **Given** Codex CLI selected, **When** applied, **Then** the Codex config contains the `clodus` MCP server entry and the Codex researcher form is installed; existing entries are preserved
- `client-registration#AC-3`: **Given** a client not installed, **When** selected, **Then** setup warns and skips it
- Edge cases: `none`

### non-interactive-setup

- `non-interactive-setup#AC-1`: **Given** an answers file equal to an interactive session's choices, **When** `clodus setup --answers file --yes` runs, **Then** resulting config and client registrations are identical
- `non-interactive-setup#AC-2`: **Given** a completed setup, **When** rerun with the same choices, **Then** no file changes
- `non-interactive-setup#AC-3`: **Given** a rerun with a provider removed, **When** applied, **Then** it is disabled in config and its keychain entry is kept unless `--purge-credentials`
- `non-interactive-setup#AC-4`: **Given** `clodus setup --check --json`, **When** run, **Then** it reports per component (binary, each self-hosted service, each provider credential, each client registration) status ok/missing/error
- Edge cases: `none`

### Plan-defined criteria (not in a story file)

These make the story criteria precise or carry out the coordinator brief. Each is traced to a story criterion or to the brief.

Carry-over 1 - wiring (brief item 1):

- `installer-plan#PC-1` (brief 1, `self-hosted-services-selection#AC-1`): **Given** `research.searxng.base_url`, `allow_public` and `timeout_seconds` in `.clodus/config.yaml`, **When** the `research` section is loaded, **Then** `Settings.SearXNG` carries them; an absent key keeps the default (`base_url` `http://127.0.0.1:18080`, `allow_public` false, `timeout_seconds` 0 = provider default); an unknown key inside `searxng` is rejected by the strict section decoder
- `installer-plan#PC-2` (brief 1, `self-hosted-services-selection#AC-1`): **Given** the application graph, **When** it is built with `backends.Module` registered by `research.Module`, **Then** the provider `searxng` is in the registry; it is disabled as `not-selected` unless `research.providers` lists it, and the default configuration (no `searxng` key) builds without error
- `installer-plan#PC-3` (brief 1, `self-hosted-services-selection#AC-1`): **Given** `research.providers` lists `searxng` and `research.order.web` is `[searxng]`, **When** the router runs a `web` query over a fake SearXNG server on loopback, **Then** the item comes from `searxng`; an invalid `base_url` (empty after trimming, no scheme, credentials in the URL, non-local IP without `allow_public`) stops the application at startup with an error that names `research.searxng.base_url`
- `installer-plan#PC-4` (brief 1): **Given** `Settings` of `research.Module`, **When** the SearXNG settings are bridged, **Then** `TimeoutSeconds` and `AllowPublic` of the configuration reach `backends.SearXNGSettings` unchanged

Carry-over 2 - strict probe (brief item 2, deferred finding f-dd999936baa3):

- `installer-plan#PC-5` (brief 2): **Given** a SearXNG instance whose answer to the probe is valid JSON without a `results` key (for example `{}` or `{"query":"x"}`), **When** `Check` runs, **Then** the status is not `ok` (`misconfigured`, message names the missing `results` key); **Given** `{"results":[]}` or a non-empty `results`, **Then** the status is `ok`; `Search` keeps accepting an answer without `results` as an empty result (behaviour of the existing bolt is unchanged)
- `installer-plan#PC-6` (brief 2): **Given** a JSON answer where `results` is `null` or not an array, **When** `Check` runs, **Then** the status is not `ok`

Setup behaviour (precision of the stories):

- `installer-plan#PC-7` (`non-interactive-setup#AC-1`): **Given** an answers file, **When** it is loaded, **Then** unknown keys, a `version` other than 1, a provider id outside the catalog (including `semantic-scholar`, paid services, `crawl4ai`, `firecrawl`, `openalex`, `crossref`), a client outside `claude`/`codex`, and a SearXNG mode outside `none`/`managed`/`external` are rejected with an error that names the key and never echoes a value that looks like a credential; a `key` or `token` field is not part of the format (unknown key)
- `installer-plan#PC-8` (`non-interactive-setup#AC-1`): **Given** flags and an answers file, **When** both set the same choice, **Then** the flag wins; `--yes` without any answers source (no file, no flags) is a usage error, and a missing required answer in a non-interactive run is a usage error that names the key (no prompt is shown)
- `installer-plan#PC-9` (`free-provider-selection#AC-2`, `#AC-4`): **Given** any subset of providers and a SearXNG selection, **When** the configuration is written, **Then** `research.providers` is the selected ids in catalog order (plus `searxng` only when selected), `research.order` per class is the default order filtered to selected ids (a class with no provider is written as an empty list), `research.limits` has an entry for every selected provider that has a published default (the values of `ratelimit.DefaultSettings`), `research.searxng` is written only when SearXNG is selected, and every other key and section of the file, with its comments, is preserved
- `installer-plan#PC-10` (`non-interactive-setup#AC-2`): **Given** an apply that would produce byte-identical content for a file, **Then** the file is not written (modification time unchanged); a file is written through a temporary file in the same directory and a rename, so an interrupted write leaves the old file
- `installer-plan#PC-11` (`self-hosted-services-selection#AC-1`): **Given** the managed SearXNG choice, **When** applied, **Then** setup runs exactly `docker compose -f <source>/deploy/compose.yaml --profile searxng up -d --wait searxng` (argument list, no shell), then probes the instance with the strict `Check`, and only a healthy instance leads to a configuration write; `deploy/compose.yaml` defines `searxng` under the profile `searxng`, publishes the port on `127.0.0.1` only, mounts `deploy/searxng/settings.yml` read-only and declares a healthcheck; `settings.yml` enables the `json` format, disables the limiter and the image proxy
- `installer-plan#PC-12` (`self-hosted-services-selection#AC-3`): **Given** a service is chosen and `docker` is not on the path or `docker compose version` fails, **When** applied, **Then** the error names the prerequisite, nothing is started and no file is written (configuration, credentials and client files unchanged); the check runs before any other step of apply
- `installer-plan#PC-13` (`self-hosted-services-selection#AC-1`): **Given** a failing `docker compose up`, a timeout or an unhealthy probe, **When** applied, **Then** the error is reported, the configuration is unchanged, and the output of docker is shown without environment values
- `installer-plan#PC-14` (`self-hosted-services-selection#AC-4`): **Given** an external instance URL, **When** it has a scheme other than http/https, carries credentials, or its host is not loopback or private and `allow_public` is not confirmed, **Then** setup rejects it before any request; when it is accepted and the strict probe is not `ok`, the configuration stays unchanged and the probe message is reported; the confirmation of a public host is a question in the interactive mode and the answers key `searxng.allow_public` in the non-interactive mode
- `installer-plan#PC-15` (`free-provider-selection#AC-3`): **Given** a free-key provider, **When** the key is entered (interactive prompt without echo, or in the non-interactive mode the environment variable `CLODUS_<NAME>` of the setup process), **Then** it is stored in the keychain entry `clodus`/`<credential name>` through the `KeyStore` port; if the keychain answers `ErrKeychainUnavailable` or an error, setup prints the variable name `CLODUS_<NAME>` to set and the run continues; the key value does not appear in any file under the project root or the Codex directory, in stdout, in stderr, in the JSON report or in an error text
- `installer-plan#PC-16` (`free-provider-selection#AC-3`): **Given** the GitHub provider and an installed `gh`, **When** the user chooses to reuse it (answers key `credentials.github-search: gh`), **Then** the token is taken from `gh auth token` through the `Runner` port and stored like a typed key; `gh` missing, failing or printing nothing is reported and the provider stays selected without a stored token (GitHub search works without a token under the lower limit)
- `installer-plan#PC-17` (`free-provider-selection#AC-1`): **Given** the catalog, **When** listed, **Then** it holds exactly `arxiv`, `deepwiki`, `context7`, `github-search` (providers) and `searxng` (service) with classes taken from the order table of the decision report, the credential kind (`keyless`, `free-key`, `optional-token`), the published limit read from `ratelimit.DefaultLimits` and the benchmark summary (accuracy in points and coverage per class) of the decision report section 3
- `installer-plan#PC-18` (`client-registration#AC-1`): **Given** `.mcp.json` with other servers, other top-level keys, or a pre-existing `clodus` entry, **When** Claude Code is applied, **Then** the file keeps every other key and server and the `clodus` entry is `{"type":"stdio","command":"clodus","args":["serve","--mcp"]}` (command is the installed binary name; an absolute path is used when `--binary` is given); a file that is not valid JSON or whose `mcpServers` is not an object is an error and is not overwritten
- `installer-plan#PC-19` (`client-registration#AC-1`, `#AC-2`): **Given** the agent definition under `<source>/agents/researcher`, **When** a client is applied, **Then** the forms are rendered with `agentdef.Render` for that client only (`.claude/agents/researcher.md` for Claude Code, `.codex/researcher/SKILL.md` for Codex CLI) under the project root through `agentdef.Write` (no write through a symlink, no path outside the root); a different `researcher` form already present is replaced because it is a generated file
- `installer-plan#PC-20` (`client-registration#AC-2`): **Given** Codex CLI selected, **When** applied, **Then** the MCP entry is written as table `[mcp_servers.clodus]` with `command` and `args` in `$CODEX_HOME/config.toml` (default `~/.codex/config.toml`; user scope, decision of this plan; `--codex-config FILE` overrides the path); every other line, table and comment of the file is preserved byte for byte, an existing `[mcp_servers.clodus]` table with its sub-tables is replaced in place, values are escaped as TOML basic strings, and a missing file or directory is created with mode 0600 / 0700
- `installer-plan#PC-21` (`client-registration#AC-3`): **Given** a selected client whose executable (`claude`, `codex`) is not on the path, **When** applied, **Then** setup prints a warning naming the client, writes none of its files, and the run exits 0; with `--check` that client is reported `missing`
- `installer-plan#PC-22` (`non-interactive-setup#AC-3`): **Given** a rerun where a provider is no longer selected, **When** applied, **Then** it is removed from `research.providers`, `research.order` and `research.limits`, its keychain entry is kept, and with `--purge-credentials` the entry is deleted through the `KeyStore` port (only entries of providers that were removed by this run; a missing entry is not an error)
- `installer-plan#PC-23` (`non-interactive-setup#AC-4`): **Given** `--check --json`, **When** run, **Then** the JSON document has the schema `{"version":1,"ok":bool,"components":[{"kind":"binary"|"service"|"credential"|"client","name":string,"status":"ok"|"missing"|"error","message":string}]}`, components in a fixed order (binary, services, credentials, clients), derived from `.clodus/config.yaml` (selected providers and SearXNG) and the clients named by `--clients` or found registered; the exit code is 0 only when every component is `ok`; `--check` writes no file and starts nothing
- `installer-plan#PC-24` (`non-interactive-setup#AC-4`): **Given** a selected free-key provider, **When** checked, **Then** the credential is `ok` when it resolves from the environment or the keychain, `missing` when it does not (a provider with an optional token is `ok` and the message says no token is set), and the check never prints the value
- `installer-plan#PC-25` (`install-script-bootstrap#AC-1`, `#AC-3`): **Given** the script, **When** it runs without a prerequisite (`go` for a source build; `curl` or `wget`, and `sha256sum` or `shasum`, for `--from-release`; `tar`), **Then** it prints `clodus install: missing prerequisite: <name>` to stderr and exits with code 3; an unsupported OS or architecture exits with code 4 and names it; arguments it does not know are passed through to `clodus setup`; `--bin-dir DIR` and the environment variable `CLODUS_BIN_DIR` select the directory, default `$HOME/.local/bin`; a bin directory outside `PATH` is reported as a warning
- `installer-plan#PC-26` (`install-script-bootstrap#AC-2`): **Given** `--from-release [--version V]`, **When** the checksum of the archive does not match `checksums.txt` or the archive is not listed in it, **Then** nothing is installed and the script exits with code 5; the base URL is `https://github.com/MorozFir/clodus/releases/download/<tag>` (`latest` resolves through `/releases/latest/download`) and `CLODUS_RELEASE_BASE_URL` overrides it; the archive holds `clodus`, `agents/` and `deploy/`, which are placed in `$XDG_DATA_HOME/clodus` (default `~/.local/share/clodus`) and passed to `clodus setup` as `--source`
- `installer-plan#PC-27` (`install-script-bootstrap#AC-1`): **Given** a source build, **When** the script runs, **Then** it passes `--source <repository root>` to `clodus setup` before the user's arguments, so `agents/` and `deploy/` of the checkout are used; the script has no logic beyond bootstrap (no provider, service or client choice)
- `installer-plan#PC-28` (`non-interactive-setup#AC-1`): **Given** the interactive mode, **When** the user answers the prompts, **Then** the questions are: SearXNG (none / managed / external URL), providers (with the catalog lines of PC-17), a key per free-key provider, clients; a prompt run and an answers run with the same choices produce identical `.clodus/config.yaml`, `.mcp.json`, Codex config and rendered forms (compared byte for byte in the tests); end of input before the last question is an error without any write

- `installer-plan#PC-29` (`client-registration#AC-2`, CP-A condition 2026-10-16): **Given** an existing Codex `config.toml` that the merge would change, **When** applied, **Then** the original is first copied byte for byte to `config.toml.clodus.bak` in the same directory (mode 0600), only when the content changes and only when no backup of that name exists yet (the first backup, the state before clodus, is never overwritten); **Given** a merge that produces identical content, **Then** no file is written and no backup is created, so a rerun is idempotent; a failing backup stops the apply before the config is touched

## Scope

Profile: `go` (bolt frontmatter override).

- `production_globs` (code only, because the gate counts non-code production files as uncovered lines; declared in `bolt.md`):
  `internal/setup/**/*.go`, `internal/research/config/config.go`, `internal/research/module.go`,
  `internal/research/fetch/backends/searxng.go`, `internal/app/app.go`. The non-code deliverables `scripts/install.sh`,
  `deploy/compose.yaml`, `deploy/searxng/settings.yml` are outside every glob: they are written by the implementer and are
  verified by tests that execute or parse them (`install_script_test.go`, `deploy_test.go`) and by the verifiers.
- `test_globs`: profile defaults (`**/*_test.go`, `**/testdata/**`, `**/testutil/**`, `**/testhelpers/**`). Shared helpers
  `internal/research/testutil/**` are not edited (not owned); the setup tests carry their own fakes in `_test.go` files.
- `stub_files` (declared in `bolt.md` before `aidlc-gate init`; bodies return zero values or `ErrNotImplemented`):
  `internal/setup/{answers,catalog,env,prompt,configfile,services,credentials,clients,codextoml,apply,check,command,module}.go`;
  existing files that gain symbols: `internal/research/config/config.go` (`SearXNGSettings`, `Settings.SearXNG`),
  `internal/research/module.go` (`backends.Module` and the settings bridge), `internal/research/fetch/backends/searxng.go`
  (strict `Check`), `internal/app/app.go` (`setup.Module`).
- Owned-path extensions requested at CP-A (beyond the five owned paths of `bolt.md`): `internal/research/config/config.go`
  and `internal/research/module.go` (brief item 1), `internal/research/fetch/backends/searxng.go` (brief item 2; the file
  belongs to a merged bolt, the change is limited to `Check` and a private helper), `internal/app/app.go` (one line
  registering `setup.Module`, needed because commands register through the application graph), and `go.mod`/`go.sum`
  (promote `golang.org/x/term` v0.45.0, present in the module cache, for key entry without echo; recommended; without it
  the prompt would echo typed keys). On approval the paths are added to `owned_paths` in `bolt.md` with the reason.
- Public interfaces touched: command `clodus setup`; files `.clodus/config.yaml` (section `research`), `.mcp.json`,
  `.claude/agents/researcher.md`, `.codex/researcher/SKILL.md`, `$CODEX_HOME/config.toml`; keychain entries
  `clodus`/`context7-api-key` and `clodus`/`github-token`; `deploy/compose.yaml`; `scripts/install.sh`; the answers file
  format (below); `rconfig.Settings.SearXNG`.

### Public interfaces (names are the contract the test author starts from; the stubs fix the final signatures)

`internal/research/config` (imported as `rconfig`): `SearXNGSettings{BaseURL string "base_url"; AllowPublic bool "allow_public"; TimeoutSeconds int "timeout_seconds"}`,
`Settings.SearXNG SearXNGSettings "searxng"`, `DefaultSearXNGURL = "http://127.0.0.1:18080"` (applied by `Load` as the default of `BaseURL`).

`internal/research/module.go`: `research.Module` additionally includes `backends.Module` and
`fx.Provide(func(Settings) backends.SearXNGSettings)`; the SearXNG provider is always constructed from the default or the
configured URL and is enabled only through `research.providers`.

`internal/research/fetch/backends`: `(*SearXNG).Check` returns a status other than `ok` when the JSON answer has no `results`
array (`StatusMisconfigured`, message names `results`); `Search` is unchanged.

`internal/setup` (package `setup`):

- Answers file, schema `version: 1`:

  ```yaml
  version: 1
  searxng:
    mode: none | managed | external      # default none
    url: http://host:port                # external only
    allow_public: false                  # external only
  providers: [arxiv, deepwiki, context7, github-search]
  credentials:                           # no values; how to obtain the key of a free-key provider
    context7: env | prompt | skip        # default env
    github-search: env | gh | skip
  clients: [claude, codex]
  ```

  Types: `Answers`, `SearXNGChoice{Mode, URL string; AllowPublic bool}`; `LoadAnswers(r io.Reader) (Answers, error)` (strict, PC-7);
  `(Answers).Validate() error`; `(Answers).Normalize() Answers` (catalog order, deduplicated).
- Catalog: `Catalog() []Entry`; `Entry{ID, Kind ("provider"|"service"), Classes []provider.Class, Credential ("keyless"|"free-key"|"optional-token"),
  CredentialName string, Limit string, Benchmark string}`; `RenderCatalog(w io.Writer) error`.
- Ports (`env.go`): `Env{Root, Source, CodexConfig string; LookPath func(string) (string, error); LookupEnv func(string) (string, bool);
  Runner Runner; Keys KeyStore; Probe func(ctx, rconfig.SearXNGSettings) backends.Health; In io.Reader; Out, Err io.Writer; Now func() time.Time}`;
  `Runner.Run(ctx, dir, name string, args ...string) ([]byte, error)`; `KeyStore{Set, Get, Delete(service, account string)}`;
  `DefaultEnv(streams) Env` (real implementations: `exec`, `go-keyring`, `os.LookupEnv`, `exec.LookPath`).
- Config file: `ApplyConfig(path string, c ConfigChange) (changed bool, err error)` with `ConfigChange{Providers []string; SearXNG *rconfig.SearXNGSettings; Limits map[string]rconfig.LimitSettings; Order map[string][]string}`; `ReadSelection(path string) (Selection, error)`.
- Services: `StartSearXNG(ctx, env Env) error`; `ValidateInstance(raw string, allowPublic bool) (rconfig.SearXNGSettings, error)`.
- Credentials: `StoreKey(env Env, entry Entry, value string) (StoreResult, error)` with `StoreResult{Stored bool; EnvVar string}`; `GitHubToken(ctx, env Env) (string, error)`; `PurgeKeys(env Env, ids []string) error`.
- Clients: `RegisterClaude(env Env, def *agentdef.Definition) (changed []string, err error)`; `RegisterCodex(env Env, def *agentdef.Definition) (changed []string, err error)`; `MergeMCPJSON(old []byte, entry MCPEntry) ([]byte, error)`; `MergeCodexTOML(old []byte, entry MCPEntry) ([]byte, error)`; `DetectClients(env Env) map[agentdef.Client]bool`.
- Apply and check: `Apply(ctx, env Env, a Answers, opts ApplyOptions) (Result, error)` with `ApplyOptions{PurgeCredentials bool; Binary string}`; `Check(ctx, env Env, opts CheckOptions) Report`; `Report{Version int; OK bool; Components []Component}`; `Component{Kind, Name, Status, Message string}`.
- Prompt: `Prompt(env Env) (Answers, error)`.
- Command: `NewCommand(...) cli.Command`; flags `--answers FILE`, `--yes`, `--check`, `--json`, `--purge-credentials`, `--source DIR`, `--root DIR`, `--codex-config FILE`, `--binary PATH`, `--searxng none|managed|URL`, `--allow-public-searxng`, `--providers LIST`, `--clients LIST`; annotated `AnnotationNoStorage`; `Module = fx.Module("setup", cli.AsCommand(NewCommand))`; usage errors exit 2 through `cli.UsageError`.

`scripts/install.sh`: `install.sh [--bin-dir DIR] [--from-release] [--version V] [--] [setup arguments...]`.

## Planned Traceability

Test ids have the form `<file>::<full test name>`, files under `internal/setup/` unless noted. Subtests are named statically
(no dynamic names) so the stability gate can re-run them. No test starts Docker, calls the network, touches the real
keychain or the real home directory: `Runner`, `KeyStore`, `LookPath`, `LookupEnv` and `Probe` are fakes, HTTP checks use
`httptest` servers on loopback, and file work happens in `t.TempDir()`.

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `install-script-bootstrap#AC-1` | `install_script_test.go::TestInstall_SourceBuildInstallsIntoBinDirAndRunsSetupWithArgs`, `install_script_test.go::TestInstall_DefaultBinDirIsHomeLocalBin`, `install_script_test.go::TestInstall_PassesSourceBeforeUserArguments`, `install_script_test.go::TestInstall_WarnsWhenBinDirNotOnPath` | script run with `sh`, fake `go` and fake `clodus` in a temp `PATH` |
| `install-script-bootstrap#AC-2` | `install_script_test.go::TestInstall_FromReleaseVerifiesChecksumThenInstalls`, `install_script_test.go::TestInstall_FromReleaseChecksumMismatchInstallsNothing`, `install_script_test.go::TestInstall_FromReleaseArchiveNotListedInstallsNothing`, `install_script_test.go::TestInstall_FromReleaseUsesBaseURLOverride` | fake `curl` copies files from a fixture directory; real `sha256sum`/`shasum` of the host |
| `install-script-bootstrap#AC-3` | `install_script_test.go::TestInstall_MissingGoNamesPrerequisiteExit3`, `install_script_test.go::TestInstall_MissingDownloaderNamesPrerequisiteExit3`, `install_script_test.go::TestInstall_MissingChecksumToolNamesPrerequisiteExit3`, `install_script_test.go::TestInstall_UnsupportedPlatformExit4` | `PATH` reduced to fakes |
| `self-hosted-services-selection#AC-1` | `services_test.go::TestStartSearXNG_RunsComposeWithProfileAndWait`, `apply_test.go::TestApply_ManagedSearXNGWritesConfigOnlyAfterHealthyProbe`, `apply_test.go::TestApply_ManagedSearXNGRoutesWebClassToSearXNG`, `deploy_test.go::TestComposeDefinesSearXNGUnderOwnProfile`, `deploy_test.go::TestComposePublishesOnLoopbackAndMountsSettingsReadOnly`, `deploy_test.go::TestSearXNGSettingsEnableJSONAndDisableLimiter` | compose and settings parsed as YAML data; `installer-plan#PC-11` |
| `self-hosted-services-selection#AC-2` | `apply_test.go::TestApply_NoServiceStartsNothingAndLeavesSearXNGDisabled`, `apply_test.go::TestApply_NoServiceDoesNotRequireDocker` | the fake runner records zero calls |
| `self-hosted-services-selection#AC-3` | `apply_test.go::TestApply_DockerMissingReportsPrerequisiteAndChangesNothing`, `apply_test.go::TestApply_ComposePluginMissingReportsPrerequisite`, `apply_test.go::TestApply_DockerCheckRunsBeforeAnyWrite` | snapshot of the whole temp tree before and after; `installer-plan#PC-12` |
| `self-hosted-services-selection#AC-4` | `services_test.go::TestValidateInstance_AcceptsLoopbackAndPrivateHosts`, `services_test.go::TestValidateInstance_RejectsSchemeCredentialsAndPublicHostWithoutConfirmation`, `apply_test.go::TestApply_ExternalInstanceWritesURLAfterHealthyProbe`, `apply_test.go::TestApply_ExternalInstanceUnhealthyLeavesConfigUnchanged`, `apply_test.go::TestApply_ExternalPublicHostNeedsAllowPublic` | `httptest` servers; `installer-plan#PC-14` |
| `free-provider-selection#AC-1` | `catalog_test.go::TestCatalog_ListsEveryFirstReleaseProviderAndService`, `catalog_test.go::TestCatalog_ExcludesPaidAndExcludedProviders`, `catalog_test.go::TestCatalog_LimitsComeFromRatelimitDefaults`, `catalog_test.go::TestRenderCatalog_ShowsClassCredentialLimitAndBenchmark` | cross-checks `ratelimit.DefaultLimits` and the order table of the decision report |
| `free-provider-selection#AC-2` | `configfile_test.go::TestApplyConfig_WritesSelectedProvidersAndFilteredOrder`, `configfile_test.go::TestApplyConfig_UnselectedProvidersAreAbsent`, `configfile_test.go::TestApplyConfig_PreservesOtherSectionsKeysAndComments`, `configfile_test.go::TestApplyConfig_ResultLoadsThroughResearchConfig`, `apply_test.go::TestApply_ProviderSelectionReachesConfig` | `installer-plan#PC-9`; the written file is decoded with `rconfig.Load` |
| `free-provider-selection#AC-3` | `credentials_test.go::TestStoreKey_StoresInKeychain`, `credentials_test.go::TestStoreKey_KeychainUnavailablePrintsEnvVarName`, `credentials_test.go::TestStoreKey_ValueNeverWrittenToAnyFile`, `credentials_test.go::TestStoreKey_ValueNeverInOutputOrErrors`, `credentials_test.go::TestGitHubToken_FromGhAuthToken`, `credentials_test.go::TestGitHubToken_GhMissingOrFailingKeepsProviderWithoutToken`, `apply_test.go::TestApply_NonInteractiveKeyComesFromProcessEnvironment`, `prompt_test.go::TestPrompt_KeyEntryIsNotEchoed` | scans the temp tree and the captured output for the key text; `installer-plan#PC-15`, `#PC-16` |
| `free-provider-selection#AC-4` | `configfile_test.go::TestApplyConfig_WritesDefaultLimitsOfSelectedProviders`, `configfile_test.go::TestApplyConfig_LimitsEqualRatelimitDefaultSettings`, `configfile_test.go::TestApplyConfig_LimitsOfUnselectedProvidersAbsent` | |
| `client-registration#AC-1` | `clients_test.go::TestRegisterClaude_WritesMCPEntryAndRendersAgent`, `clients_test.go::TestMergeMCPJSON_PreservesOtherServersAndKeys`, `clients_test.go::TestMergeMCPJSON_ReplacesExistingClodusEntry`, `clients_test.go::TestMergeMCPJSON_InvalidJSONIsNotOverwritten`, `clients_test.go::TestRegisterClaude_RefusesSymlinkedTarget` | `installer-plan#PC-18`, `#PC-19` |
| `client-registration#AC-2` | `codextoml_test.go::TestMergeCodexTOML_AppendsTableToExistingFile`, `codextoml_test.go::TestMergeCodexTOML_PreservesEverythingElseByteForByte`, `codextoml_test.go::TestMergeCodexTOML_ReplacesExistingClodusTableAndSubtables`, `codextoml_test.go::TestMergeCodexTOML_EscapesSpecialCharacters`, `codextoml_test.go::TestMergeCodexTOML_CreatesMissingFileWithMode0600`, `clients_test.go::TestRegisterCodex_WritesConfigAndInstallsForm`, `clients_test.go::TestRegisterCodex_HonoursCodexHomeAndOverride` | the table parser is checked against properties below |
| `client-registration#AC-2` (backup) | `codextoml_test.go::TestRegisterCodex_BacksUpExistingConfigBeforeChange`, `codextoml_test.go::TestRegisterCodex_KeepsFirstBackupOnLaterChanges`, `codextoml_test.go::TestRegisterCodex_UnchangedConfigCreatesNoBackupAndNoWrite`, `codextoml_test.go::TestRegisterCodex_BackupFailureLeavesConfigUntouched` | `installer-plan#PC-29` |
| `client-registration#AC-3` | `clients_test.go::TestApply_ClientNotInstalledWarnsAndSkips`, `clients_test.go::TestApply_ClientNotInstalledWritesNoFileOfThatClient`, `clients_test.go::TestDetectClients_UsesLookPath` | `installer-plan#PC-21` |
| `non-interactive-setup#AC-1` | `apply_test.go::TestApply_AnswersRunAndPromptRunProduceIdenticalFiles`, `prompt_test.go::TestPrompt_ProducesAnswersEqualToFile`, `answers_test.go::TestLoadAnswers_StrictDecodeRejectsUnknownKeys`, `answers_test.go::TestLoadAnswers_RejectsUnknownProviderAndPaidServices`, `answers_test.go::TestLoadAnswers_RejectsSecretFields`, `command_test.go::TestSetup_FlagsOverrideAnswersFile`, `command_test.go::TestSetup_YesWithoutAnswersIsUsageError`, `command_test.go::TestSetup_NonInteractiveMissingRequiredAnswerIsUsageError`, `prompt_test.go::TestPrompt_EndOfInputBeforeLastQuestionWritesNothing` | `installer-plan#PC-7`, `#PC-8`, `#PC-28` |
| `non-interactive-setup#AC-2` | `apply_test.go::TestApply_RerunWithSameChoicesChangesNoFile`, `apply_test.go::TestApply_RerunKeepsModificationTimes`, `configfile_test.go::TestApplyConfig_IdenticalContentIsNotWritten`, `configfile_test.go::TestApplyConfig_WriteIsAtomicThroughRename` | content hash and mtime of every file before and after; `installer-plan#PC-10` |
| `non-interactive-setup#AC-3` | `apply_test.go::TestApply_RemovedProviderDisabledInConfigKeychainEntryKept`, `apply_test.go::TestApply_PurgeCredentialsDeletesEntriesOfRemovedProviders`, `apply_test.go::TestApply_PurgeCredentialsKeepsEntriesOfSelectedProviders`, `credentials_test.go::TestPurgeKeys_MissingEntryIsNotAnError` | `installer-plan#PC-22` |
| `non-interactive-setup#AC-4` | `check_test.go::TestCheck_ReportsEveryComponentKind`, `check_test.go::TestCheck_JSONSchemaAndFixedOrder`, `check_test.go::TestCheck_MissingCredentialClientAndServiceStatuses`, `check_test.go::TestCheck_ErrorStatusOnUnhealthyService`, `check_test.go::TestCheck_NeverPrintsCredentialValue`, `check_test.go::TestCheck_WritesNothingAndStartsNothing`, `command_test.go::TestSetupCheck_ExitCodeZeroOnlyWhenAllOk`, `command_test.go::TestSetupCheck_JSONOutputOnStdout` | `installer-plan#PC-23`, `#PC-24` |
| `installer-plan#PC-1` | `internal/research/config/searxng_settings_test.go::TestLoad_SearXNGKeysAreDecoded`, `internal/research/config/searxng_settings_test.go::TestLoad_SearXNGDefaultsWhenAbsent`, `internal/research/config/searxng_settings_test.go::TestLoad_UnknownKeyInSearXNGIsRejected` | |
| `installer-plan#PC-2`, `#PC-3`, `#PC-4` | `internal/research/searxng_wiring_test.go::TestModule_RegistersSearXNGDisabledByDefault`, `internal/research/searxng_wiring_test.go::TestModule_DefaultConfigurationBuilds`, `internal/research/searxng_wiring_test.go::TestModule_SelectedSearXNGServesWebQuery`, `internal/research/searxng_wiring_test.go::TestModule_InvalidBaseURLStopsStartupNamingTheKey`, `internal/research/searxng_wiring_test.go::TestModule_SettingsBridgeCarriesTimeoutAndAllowPublic` | fx graph with the state module as in the rate-limit wiring test; a loopback `httptest` server |
| `installer-plan#PC-5`, `#PC-6` | `internal/research/fetch/backends/probe_strict_test.go::TestCheck_JSONWithoutResultsKeyIsNotOK`, `internal/research/fetch/backends/probe_strict_test.go::TestCheck_EmptyResultsArrayIsOK`, `internal/research/fetch/backends/probe_strict_test.go::TestCheck_ResultsNullOrNotArrayIsNotOK`, `internal/research/fetch/backends/probe_strict_test.go::TestSearch_AnswerWithoutResultsStillEmpty` | new file only; the locked tests of the merged bolt are not edited |
| `installer-plan#PC-7`-`#PC-29` | covered by the story rows above | each is listed in the Notes column of its story |
| app wiring | `graph_test.go::TestAppGraph_RegistersSetupCommand`, `graph_test.go::TestSetupCommand_HelpWorksWithoutStorage` | `internal/setup/graph_test.go` builds the graph with `app.Module` |

Criteria marked `manual`: none. Two behaviours are not exercised against the real thing and are listed for CP-C as
residual risks, not as criteria: a real `docker compose up` of SearXNG, and a real `codex` / `claude` installation (the
gateway-to-client end-to-end belongs to the later bolt `researcher-agent-integration`).

## Properties

- `non-interactive-setup#AC-2`: For any answers `a`, applying `a` twice in a row SHALL leave every file byte-identical after the second apply (`Apply(Apply(x)) == Apply(x)` on the file tree).
- `non-interactive-setup#AC-1`: For any valid answers `a`, the file tree produced by the prompt path fed with the choices of `a` SHALL equal the file tree produced by the answers path.
- `free-provider-selection#AC-2`: For any subset S of the catalog providers and any SearXNG choice, every id in `research.providers` and in `research.order` of the written configuration SHALL belong to S plus `searxng` when selected, and every id of S SHALL appear in `research.providers`.
- `client-registration#AC-2`: For any TOML text `t` that does not contain `[mcp_servers.clodus]`, `MergeCodexTOML(t)` SHALL contain `t` as an exact prefix, and merging twice SHALL equal merging once.
- `client-registration#AC-1`: For any JSON object `o` with an `mcpServers` object, `MergeMCPJSON(o)` SHALL keep every server and top-level key of `o` other than `clodus` with an equal value.
- `free-provider-selection#AC-3`: For any key string `k` (arbitrary UTF-8 up to 4 KiB, including quotes, newlines and `#`), after `StoreKey` and `Apply` no file under the project root or the Codex directory SHALL contain `k` and neither the output nor an error text SHALL contain `k`.
- `installer-plan#PC-7`: For any answers text, `LoadAnswers` SHALL either return answers that pass `Validate` or return an error; it SHALL NOT panic.

## Security Surface

- Entry points: CLI flags and the answers file (untrusted data from a team repository or CI), the interactive input
  stream, the environment of the setup process (`CLODUS_*` keys, `CODEX_HOME`, `HOME`), arguments of `scripts/install.sh`
  and the environment `CLODUS_RELEASE_BASE_URL`, existing user files read for merging (`.mcp.json`, `config.toml`,
  `.clodus/config.yaml`), output of `docker`, `gh`.
- Trust boundaries: answers/flags to the apply plan (provider ids and URLs validated against the catalog and the SearXNG
  address policy before any effect); downloaded release archive to the filesystem (checksum before extraction; archive
  members confined to the target directory, no absolute paths or `..`); secrets from env/keychain/`gh` to the keychain
  only.
- Sinks: file writes under the project root, `$CODEX_HOME` and `$XDG_DATA_HOME` (symlink and traversal checks, atomic
  rename, mode 0600 for the Codex config); process execution (`docker compose`, `gh auth token`, `go build`, `tar`) with
  argument lists and no shell, fixed executable names; the keychain; stdout/stderr/JSON report/logs (never a key value,
  never a full environment); HTTP requests of the health probe (SearXNG address policy of the merged bolt: loopback or
  private unless `allow_public`, no redirects, size cap); TOML and JSON text generated from values (escaped).
- Resource use: input size caps for the answers file (64 KiB) and for merged files (1 MiB); timeouts for `docker compose
  up --wait` (3 min) and the probe (provider default); the script uses `set -eu` and quotes every expansion.
- Not applicable: network exposure of SearXNG beyond loopback (the compose file publishes on 127.0.0.1 only); remote code
  from the release archive is not executed by the script except the installed `clodus` binary after the checksum check.

## Loop budget

- `max_rounds`: 4; `max_extra_rounds`: 2 (project defaults are 3 and 1).
- Justification: five stories, 18 acceptance criteria and 29 plan-defined criteria across Go packages, a POSIX shell script
  and compose files; the surface includes secrets handling, file merging of user-owned files, process execution and a
  download-verify-install path. The guard and rate-limit bolts of this intent, with a narrower surface, used four rounds and
  two extra rounds respectively, and the shell/TOML parts are new ground for the verifiers. The values are recorded as the
  `verification.loop` override in `bolt.md` before `init`.

## Loop Overrides

| Key | Value | Reason |
|-----|-------|--------|
| `profile` | `go` | the repository default profile is `ts`; the Go module exists since the skeleton bolt |
| `loop` | `max_rounds` 4, `max_extra_rounds` 2 | see Loop budget |
| `production_globs` | code only, see Scope | non-code files are counted as uncovered lines by the coverage gate |
| `stub_files` | see Scope | declared in `bolt.md` before `aidlc-gate init` |

Thresholds follow `memory-bank/verification.yaml` (changed-line coverage 0.8, stability runs 3). The first test set covers
the error branches of each function so coverage is met without end-to-end subprocess tests; the shell script is exercised
by tests that run it, but its lines do not count toward coverage because it is outside `production_globs`.

## Domain Model

Not applicable (no domain rules beyond the criteria). The one invariant that shapes the design: the configuration file is the
single source of truth of what is selected; `apply` derives every effect from `Answers` and writes the configuration last
(after the service is healthy), and `--check` derives every component from the configuration.

## Decisions Taken in This Plan (for CP-A)

1. Codex configuration scope: user scope `$CODEX_HOME/config.toml` (default `~/.codex/config.toml`); the MCP entry is a text-level merge of one
   `[mcp_servers.clodus]` table, because the repository has no TOML library and a new dependency is avoided. The Codex researcher form stays
   project-scoped (`.codex/researcher/SKILL.md`) as rendered by `agentdef`.
1a. CP-A condition: the Codex config is backed up (`config.toml.clodus.bak`, first state only) before any change and the merge is idempotent (PC-29).
2. Source of `agents/` and `deploy/`: the `--source` directory (checkout root for a source build, `$XDG_DATA_HOME/clodus` for a release
   archive); the binary does not embed them because embedding cannot reach directories outside its package.
3. The SearXNG provider is always constructed (default `http://127.0.0.1:18080`) and enabled only through `research.providers`, so an
   unconfigured installation starts without error.
4. `--check` derives the component list from `.clodus/config.yaml`; clients checked are those named by `--clients` or, when absent,
   those with a registration on disk.
5. Non-interactive key supply: the environment variable `CLODUS_<NAME>` of the setup process, stored in the keychain; there is no
   key field in the answers file.
6. The strict probe changes `Check` only (`Search` keeps its tolerance), so no locked test of the merged bolt changes.

## Prior Decisions

- `memory-bank/standards/decision-index.md` does not exist; no recorded decision constrains the bolt.
- Decision report `search-tool-decision.md` (approved 2026-10-11): provider and order table (section 4), adapters (section 9), SearXNG
  weight and settings (section 8), benchmark figures used for the catalog lines (section 3).
- Coordinator brief: SearXNG only as self-hosted service; free providers only; clients Claude Code and Codex; never start Docker in
  tests; carry-over items 1 and 2; findings f-dd999936baa3 (strict probe) deferred from `research-gateway-self-hosted-backends`.
- Previous bolts: `research-gateway-rate-limits` (limit defaults and ids: `github-search`), `research-gateway-keyless-providers`
  (credential reference names `context7-api-key`, `github-token`), `research-gateway-self-hosted-backends` (SearXNG address policy and
  `Check`), `researcher-agent-definition` (`agentdef.Render/Write/Check`).
- Lessons applied: statically named subtests; formatting and lint of tests before the lock; first test set covers error branches;
  production globs are code only; the topic branch is not merged after CP-B.
