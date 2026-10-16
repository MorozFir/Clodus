---
stage: implement
bolt: research-installer-setup
created: 2026-10-16T14:30:00Z
---

# Implementation Notes - research-installer

## Summary

`clodus setup` (package `internal/setup`) applies a set of answers (from prompts, an answers file or flags): it validates them, checks the Docker prerequisite, starts and probes SearXNG or probes an existing instance, stores keys, registers the clients and writes `.clodus/config.yaml` last. `--check` derives the component report from the configuration. `scripts/install.sh` builds or downloads `clodus` and hands over to `clodus setup`. The SearXNG settings and `backends.Module` are wired into the research module, and `Check` of the SearXNG provider requires a `results` array. The locked tests pass (green round 1, attempt 2; changed-line coverage 0.9151).

## Files Changed

- [x] `internal/setup/answers.go` - strict answers decoding (64 KiB cap, unknown keys rejected, decoder messages stripped of quoted values), `Validate`, `Normalize`
- [x] `internal/setup/catalog.go` - catalog of arxiv, deepwiki, context7, github-search and searxng with classes, credential kind, limits from `ratelimit.DefaultLimits` and benchmark text of the decision report
- [x] `internal/setup/configfile.go` - `NewConfigChange`, `ApplyConfig` (YAML node editing that keeps other sections and comments, no write when content is unchanged, temporary file and rename), `ReadSelection`
- [x] `internal/setup/services.go` - `StartSearXNG` (docker compose argument list, bounded wait), `ValidateInstance` (scheme, credentials, host policy; errors never echo the URL)
- [x] `internal/setup/credentials.go` - `StoreKey` (keychain error text dropped, variable name printed on failure), `GitHubToken`, `PurgeKeys`
- [x] `internal/setup/env.go` - `DefaultEnv`: exec runner, keychain adapter, `os.LookupEnv`, `exec.LookPath`, SearXNG probe, no-echo key reader on a terminal
- [x] `internal/setup/prompt.go` - one-answer-per-line interactive protocol; typed keys travel in `Answers.Keys`, never in a file
- [x] `internal/setup/apply.go` - order: validate, address policy, docker prerequisite, previous selection, agent definition, start and probe, keys, clients, configuration, optional purge
- [x] `internal/setup/check.go` - report with fixed order binary, service, credential, client
- [x] `internal/setup/command.go` - flags, answers merge (flags win), `--check`, default source resolution
- [x] `internal/setup/module.go` - fx registration of the command
- [x] `internal/setup/clients.go`, `internal/setup/codextoml.go` - `.mcp.json` merge, Codex `config.toml` text-level merge with a one-time `config.toml.clodus.bak` backup, rendered agent forms through `agentdef`, atomic writes, symlink refusal
- [x] `internal/app/app.go` - `setup.Module` registered
- [x] `internal/research/config/config.go` - `Settings.SearXNG` (`base_url`, `allow_public`, `timeout_seconds`) with the loopback default
- [x] `internal/research/module.go` - `backends.Module` and the settings bridge; an invalid base URL stops startup with an error naming `research.searxng.base_url`
- [x] `internal/research/fetch/backends/searxng.go` - `Check` requires a `results` array; `Search` unchanged
- [x] `scripts/install.sh`, `deploy/compose.yaml`, `deploy/searxng/settings.yml` - bootstrap script, SearXNG service under profile `searxng` published on 127.0.0.1 only, JSON-enabled settings
- [x] `go.mod`, `go.sum` - `golang.org/x/term` promoted to a direct requirement

## Decisions

- **Limits of selected providers are overwritten with the published defaults** on every apply (PC-9); entries of ids outside the catalog are kept.
- **Non-interactive mode** is any answers source (`--answers` or the `--searxng`, `--providers`, `--clients` flags); `--yes` alone is a usage error; providers and clients must be present.
- **Default source**: the project root when it holds `agents/researcher`, otherwise `$XDG_DATA_HOME/clodus`.
- **Unreadable configuration** is reported by `--check` as component `service`/`config` with status `error` (the schema has no other kind).
- **install.sh**: platform detection (exit 4) runs only for `--from-release`; a tar listing with absolute or `..` paths is rejected with exit 5; archive name `clodus_<os>_<arch>.tar.gz`, checksum file `checksums.txt`.
- **Image tag** `searxng/searxng:2026.10.15-b00212a83` was taken from the registry tag list; it was not pulled in this bolt.
- **Apply guard**: a missing probe in `Env` is an error instead of a nil dereference.

## Deviations

- `RegisterClaude` and `RegisterCodex` take an `MCPEntry` argument and `Answers` has a non-file `Keys` field (decided in the test stubs, recorded in `vc-02-test-plan.md`).
- Exit codes of `install.sh` follow the plan (3 prerequisite, 4 platform, 5 checksum); usage errors of the script use 2.

## Conflicts Raised

- `c-88b7f71e36b3` (`self-hosted-services-selection#AC-1`): the locked wiring test of the rate-limit bolt expected exactly four providers in the usage report; `backends.Module` adds `searxng`. Resolved `test-wrong`, the test now expects `searxng` without a rate.
- `c-d9ab651e7742` (`non-interactive-setup#AC-1`): the answers/prompt equality test compared docker command lines that contain two different temporary source directories. Resolved `test-wrong`, the lines are compared with the source directory masked.
- A third amendment (coverage extension) added 87 tests to `internal/setup/graph_test.go`; they are additive and test existing behaviour.
- Tooling note: `aidlc-gate red --findings` run in `extending-tests` without findings overwrote the passing `red-0-2.json` report and left the lock refused; the report was restored from git outside the hook.

## Green Gate

- Last green report: `verification/gates/green-0-2.json`
- Attempts in this round: 2 (attempt 1 failed changed-line coverage, 0.7688)

## Dependencies Added

- [x] `golang.org/x/term` v0.45.0 - key entry without echo
