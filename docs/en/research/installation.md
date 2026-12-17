# Installation

[Русский](../../ru/research/installation.md)

The toolkit as a whole, including the `clodus` binary and the MCP registrations, is installed with `npx clodus install`;
see [Installation](../install/README.md). This page describes the standalone `scripts/install.sh` flow.

## 1. Prerequisites

| Need | When |
|------|------|
| Go | `scripts/install.sh` builds `clodus` from the checkout (default mode) |
| `curl` or `wget`, `sha256sum` or `shasum`, `tar` | `scripts/install.sh --from-release` |
| Docker with the compose plugin | managed SearXNG (`--searxng managed`) |
| `gh` | optional: reads the GitHub token with `gh auth token` |
| `claude` and/or `codex` on the path | clients to register (`clodus setup --check` reports them) |

## 2. `scripts/install.sh`

The script installs the binary and then runs `clodus setup` with all remaining arguments. It makes no choice of
providers, services or clients itself.

```sh
scripts/install.sh [--bin-dir DIR] [--from-release [--version TAG]] [--] [clodus setup arguments]
```

| Option or variable | Meaning |
|--------------------|---------|
| `--bin-dir DIR`, `CLODUS_BIN_DIR` | Directory for the binary; default `$HOME/.local/bin` |
| `--from-release` | Download `clodus_<os>_<arch>.tar.gz` from the release address instead of building; verifies the SHA-256 from `checksums.txt`; places `agents/` and `deploy/` in `$XDG_DATA_HOME/clodus` (default `$HOME/.local/share/clodus`) |
| `--version TAG` | Release tag for `--from-release`; default is the latest release |
| `CLODUS_RELEASE_BASE_URL` | Overrides the release address |
| `--` | Everything after it goes to `clodus setup` untouched |

Exit codes: 2 usage or environment error, 3 missing prerequisite, 4 unsupported platform, 5 checksum failure.

Without `--from-release` the binary is built with `go build ./cmd/clodus` and `clodus setup` reads `agents/` and
`deploy/` from the checkout. Supported platforms of a release install: Linux and macOS, amd64 and arm64.

## 3. `clodus setup`

`clodus setup` asks for the choices below, applies them and prints the files that changed. It is idempotent: a second
run with the same answers changes nothing.

| Choice | Values |
|--------|--------|
| SearXNG | `none`, `managed` (container from `deploy/compose.yaml`), or the URL of an existing instance |
| Providers | `arxiv`, `deepwiki`, `context7`, `github-search` |
| Key source per provider with a key | Context7: `env`, `prompt`, `skip`; GitHub: `env`, `gh`, `skip` |
| Clients | `claude`, `codex` |

Interactive run (no flags): one question per line on standard input. Non-interactive run: `--yes` together with an
answers source, either `--answers FILE` or the flags `--searxng`, `--providers` and `--clients`.

```sh
clodus setup --clients claude --searxng managed --providers arxiv,deepwiki,context7,github-search --yes
clodus setup --answers answers.yaml --yes
```

Flags:

| Flag | Meaning |
|------|---------|
| `--answers FILE` | Answers file (below) |
| `--yes` | Do not ask questions; needs an answers source |
| `--searxng VALUE` | `none`, `managed` or an instance URL |
| `--allow-public-searxng` | Allow a SearXNG host that is neither loopback nor private |
| `--providers LIST` | Comma-separated provider ids |
| `--clients LIST` | Comma-separated clients |
| `--check` | Report the status of every component; writes nothing, starts nothing; exits non-zero when a component is not ok |
| `--json` | With `--check`: print the report as JSON |
| `--purge-credentials` | Delete the keychain entries of providers that were removed from the selection |
| `--source DIR` | Directory with `agents/` and `deploy/`; default is the project root when it holds `agents/researcher/agent.yaml`, otherwise `$XDG_DATA_HOME/clodus` |
| `--root DIR` | Project root; default `.` |
| `--codex-config PATH` | Codex configuration file; default `$CODEX_HOME/config.toml`, else `$HOME/.codex/config.toml` |
| `--binary NAME` | Binary name or path written into the client registration; default `clodus` |

### Answers file

```yaml
version: 1
searxng:
  mode: managed        # none | managed | external
  # url: http://127.0.0.1:18080   # required for external
  # allow_public: false           # external only
providers: [arxiv, deepwiki, context7, github-search]
credentials:
  context7: env        # env | prompt | skip
  github-search: gh    # env | gh | skip
clients: [claude]
```

The file is read strictly (at most 64 KiB): unknown keys, a wrong version or ids outside the catalog are rejected. Keys
typed in the interactive prompt are never read from or written to a file.

### What a run changes

| Target | Change |
|--------|--------|
| `.clodus/config.yaml` | The `research` section: `providers`, `order` per class, `limits` and, when SearXNG is selected, `searxng`. Other keys and comments are preserved |
| `.mcp.json` | Claude Code: server `clodus` = `clodus serve --mcp` (stdio); other servers are kept |
| `.claude/agents/researcher.md` | Claude Code form of the researcher |
| Codex `config.toml` | Table `[mcp_servers.clodus]` with `command` and `args`; a one-time backup `config.toml.clodus.bak` is written before the first change |
| `.codex/researcher/SKILL.md` | Codex CLI form of the researcher |

Order of work: prerequisite check (Docker for managed SearXNG), SearXNG start and health probe, keys, client
registration, configuration file last. A failed health probe stops the run before any key or file is written.

## 4. Provider catalog

| Id | Classes | Credential | Published limit applied by default |
|----|---------|------------|-------------------------------------|
| `arxiv` | paper | none | 1 request per 3 s |
| `deepwiki` | docs, code | none | 60 per 60 s (unpublished, conservative) |
| `context7` | docs | free key | 60 per 60 s and 32 per day (free plan, 1000 calls per month) |
| `github-search` | code | optional token | 10 per 60 s (unauthenticated search limit) |
| `searxng` (service) | web, docs, paper | none | none (self-hosted) |

## 5. Credentials

Free keys only. A credential is read from the environment variable `CLODUS_<NAME>` first, then from the operating system
keychain (service `clodus`).

| Provider | Credential name | Environment variable | Required |
|----------|-----------------|----------------------|----------|
| `context7` | `context7-api-key` | `CLODUS_CONTEXT7_API_KEY` | yes: without it the provider is disabled (`no-credential`); the key is the free Context7 key |
| `github-search` | `github-token` | `CLODUS_GITHUB_TOKEN` | no: without a token the search works under the lower unauthenticated limit |

- `prompt` stores the typed key in the keychain. When the keychain is unavailable, setup prints the variable to set and
  continues.
- `gh` stores the output of `gh auth token`.
- A key never reaches a file, a log, an output or an error text. The configuration file accepts credentials only as
  `cred:<name>` references.
- `clodus config --check` reports whether the keychain is available. `clodus setup --check` reports every credential:
  `ok` when set in the environment or stored in the keychain, `missing` otherwise (an absent GitHub token is `ok`).

## 6. Self-hosted SearXNG

SearXNG is the only service of the release. It starts only with the compose profile `searxng`:

```sh
docker compose -f deploy/compose.yaml --profile searxng up -d --wait searxng
```

`clodus setup --searxng managed` runs this command (time limit 3 minutes) and then probes the instance.

- Image `searxng/searxng:2026.10.15-b00212a83`, pinned to a version tag.
- The container uses the host network (`network_mode: host`), so its outbound traffic follows the host routes and
  firewall, including a VPN. Docker Desktop needs host networking enabled.
- The server listens on `127.0.0.1:18080` only; the default `research.searxng.base_url` is
  `http://127.0.0.1:18080`. The instance is local-only by default.
- `deploy/searxng/settings.yml` is mounted read-only: JSON output enabled, limiter and image proxy off, Bing and Yahoo
  enabled, engines that refuse unattended queries disabled.
- The container health check runs a JSON search, so `healthy` means that the JSON format is enabled and engines answer.
  The first start can take about 40 s when external DNS lookups of the image time out.
- Stop it with `docker compose -f deploy/compose.yaml --profile searxng down`.

An existing instance is used with `--searxng URL`. The URL must be http or https, must not carry credentials and must
point to a loopback or private host; any other host needs `--allow-public-searxng` (`allow_public: true`). The instance
must return JSON (`json` in `search.formats` of its `settings.yml`); the health probe says so when it does not.

## 7. Verify

```sh
clodus setup --check            # binary, SearXNG, credentials, clients
clodus setup --check --json
clodus agent check              # rendered client forms equal the canonical definition
clodus research web-search "sqlite maximum database size" --limit 3
```
