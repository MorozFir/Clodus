---
stage: implement
bolt: research-gateway-routing
created: 2026-10-10T01:00:00Z
---

# Implementation Notes - research-gateway

## Summary

The research module is implemented behind the stub signatures: configuration section, provider port with the fx registry, the
router with fallback, retry and decorators, the SSRF-guarded page fetcher with extraction and the `fetch_log` table, the service,
the five MCP tools and the `research` CLI group. `internal/mcp` gained `ToolError` surfacing, encode-failure logging and
argument canonicalization. All locked tests pass with `go test -race ./...`, `go build`, `go vet` and `golangci-lint` report
nothing. The green gate stops at the stability step for a reason outside the production code (see Green Gate).

## Files Changed

- [x] `internal/research/config/config.go` - decodes the `research` section over the defaults (20 s provider timeout, 2 MiB, 15 s, 5 redirects) through the shared section decoder; module provides `Settings`.
- [x] `internal/research/provider/registry.go` - registry built from the provider group: duplicate ids fail, selection (`not-selected`) is decided before the credential lookup, `secrets.ErrNotFound` anywhere in the chain gives `no-credential`, other resolver errors fail construction; `Enabled` follows `order[class]` when present, else `research.providers`; `AsProvider` annotates a constructor as `Provider` into the group.
- [x] `internal/research/provider/errors.go` - `RateLimitError.Is` matches `ErrRateLimited`.
- [x] `internal/research/router/router.go` - per-provider attempts with the per-attempt timeout, classification (timeout, rate-limited, quota-exhausted, empty, error), one retry after a rate limit with the wait capped at 5 s, parent cancellation ends the call without fallback, version-ignored note, item stamping, per-call cost, `AllFailedError` and `ErrNoProvider`.
- [x] `internal/research/router/decorator.go` - `AsDecorator` wraps the constructor result with a sequence number taken when `AsDecorator` is evaluated; `NewFromParams` sorts the fx group by it, so registration order survives group shuffling.
- [x] `internal/research/fetch/fetch.go` - fetcher: http/https only, default transport ignores proxy variables and checks the policy on the dialled address of every connection (so every redirect hop and every DNS answer), redirect limit, decoded-size limit with rune-safe cut, timeout, status handling, unsupported content as a page; error text of the HTTP client is stripped of the URL.
- [x] `internal/research/fetch/policy.go` - `PublicOnly`: denies loopback, private, link-local, multicast, unspecified, CGNAT, benchmark, documentation, reserved, NAT64, Teredo, 6to4, zone-scoped addresses and the IPv4-mapped forms of the IPv4 ranges.
- [x] `internal/research/fetch/extract.go` - HTML and XHTML through go-readability, plain text as is, other types `ErrUnsupportedContent` carrying the media type; whitespace normalization.
- [x] `internal/research/fetch/log.go` - `fetch_log` access with parameterized SQL, embedded migration selected with `fs.Sub`, module name `research_fetch`.
- [x] `internal/research/fetch/migrations/00001_create_fetch_log.sql` - creates `fetch_log` and the session index.
- [x] `internal/research/tools/service.go` - service: search and fetch, audit event per call on a context detached from the request, fetch log row for a completely read body even after cancellation, client-facing errors (`ToolError`) for routing failures and fetch rejections, the lazy `Source` holder and `NewServiceFromParams`.
- [x] `internal/research/tools/tools.go` - five MCP tool definitions with strict input schemas and full output schemas; fx module.
- [x] `internal/research/tools/commands.go` - `research` command group with the five subcommands, `--json` prints the same JSON as the tool result on one line, text listing otherwise, `--limit` range check as usage error.
- [x] `internal/research/module.go` - composes the sub-modules and bridges `*secrets.Resolver` to `provider.CredentialResolver`.
- [x] `internal/mcp/server.go` - `ToolError` (also wrapped) becomes an `isError` result with its text only and no error-level log; encode failure is logged with tool name and error; duplicate keys and keys differing only in case are rejected at any depth, the handler receives the compact form of the validated document.
- [x] `internal/app/app.go` - `research.Module` added to `app.Module`; `openStorage` takes `*tools.Service` as a third argument (see Deviations).

## Decisions

- **Late-bound service (interface note 20)**: tool and command constructors take only the `Source` holder, which has no dependencies; the holder is bound when fx builds the `Service`. `openStorage` runs only in the second graph of `app.Run` (commands that need storage), so storage-free commands never construct the service, the config reader or the state directory. Alternatives rejected: a holder that opens config, state and audit itself (it would bypass the fx graph, so a decorated `Fetcher` and registered providers would not be used); module-scoped decorators (not visible to the root invoke).
- **Decorators and retries**: decorators run inside the single-attempt function, so the one retry after a rate limit runs them again.
- **Failure texts**: routing failures are `ToolError` with provider ids and reason codes only; provider error text never reaches results, logs or the audit file.
- **Fetch rejection texts**: `fetch rejected: scheme | private-address | redirects | http-status`. Other fetch errors (network, timeout) stay internal and masked by the server.
- **Audit failure**: a failed audit write makes the call fail with an internal error (a client-facing error of the same call is dropped so that the failure is logged). A failed fetch log write also fails the fetch.
- **Audit argument hash**: SHA-256 over tool name and the argument values of the service call (not the raw protocol bytes, which the CLI path does not have).
- **Unsupported content**: the page carries status `unsupported-content`, the media type, empty text and empty hash; it is logged.
- **Fetcher without `Content-Type`**: type is sniffed from the first 512 bytes.

## Deviations

- `internal/app/app.go` changes three places instead of one registration line: the module list, the import block, and the signature of `openStorage` (third parameter `*tools.Service`). Reason: without it nothing binds the late-bound service in the graph that has storage. Behaviour of storage-free commands is unchanged.
- `Order` in `Settings` is keyed by class name string and the migration module is `research_fetch` (interface notes 1 and 2, already approved).
- `Params.Decorators` of the router has an unexported member type (sequence wrapper) instead of `[]Decorator` (interface note 7).

## Conflicts Raised

None.

## Green Gate

- Last green report: `verification/gates/green-0-1.json`
- Attempts in this round: 1
- Result: exit code 3. Build, lint and tests (with `-race`) pass; the stability step fails with two flaky ids, `internal/research/fetch/policy_test.go::TestPublicOnly_Table/allows_` and `.../denies_`. The ids come from the gate's scan of the locked test, which reads the literal prefix of the dynamic subtest names (`"allows "+raw`, `"denies "+raw`); the reruns report only the full subtest names, so the truncated ids are never found. All real subtests pass in every run (checked with `go test -json -count=3`). This cannot be changed from production code; it needs a decision on the gate or the test names. Coverage was not evaluated by the gate; a local run shows every function of the changed packages at or above 66 percent and most at 100 percent.

## Dependencies Added

None. `github.com/go-shiori/go-readability` and `golang.org/x/net` were already pinned in `go.mod` by the stubs and are now used by `fetch/extract.go`.

## Developer Notes

- `research.Module` expects `*secrets.Resolver`, `*config.Config`, `*state.Store` and `*audit.Logger` from the application graph; tests that build the graph without `app.Module` must provide them, as `module_test.go` does.
- A keyed provider added by a later bolt registers with `provider.AsProvider`; a guard or budget registers with `router.AsDecorator` and sees every attempt, including the retry.
- `f-2c9faa38a0cf` (`app.Run` builds the graph twice) is untouched; the late-bound service relies on that second build.
