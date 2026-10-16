---
stage: implement
bolt: research-gateway-self-hosted-backends
created: 2026-10-16T09:00:00Z
---

# Implementation Notes - research-gateway

## Summary

The stubs of package `internal/research/fetch/backends` are replaced with the SearXNG provider, local page extraction,
the default order data and an fx module. All locked tests of the package pass with `go test -p 2`, and
`golangci-lint run` on the package reports no issues.

## Files Changed

- [x] `internal/research/fetch/backends/searxng.go` - package doc and sentinel errors (the former `errors.go`, deleted so that no file without statements remains); provider over a SearXNG instance: settings validation, a client that does not follow redirects and ignores proxy variables, JSON search with a bounded body, HTTP 429 mapped to a rate limit error with Retry-After, health probe.
- [x] `internal/research/fetch/backends/local_extract.go` - page extraction over the page fetcher; the final URL is checked for scheme; a literal address is checked by the policy (default public-only); a host name is resolved by the injectable `Resolver` (`WithResolver`, default system resolver) and the URL is refused with `fetch.ErrPrivateAddress` when any resolved address is not allowed or none is returned; a resolver failure is returned wrapped. The `Extract` doc comment describes this.
- [x] `internal/research/fetch/backends/defaults.go` - default per-class order (fresh map per call) and the default extraction id.
- [x] `internal/research/fetch/backends/errors.go` - deleted; its content moved to `searxng.go`.
- [x] `internal/research/fetch/backends/module.go` - fx module providing the SearXNG provider into the provider group from a settings value.
- [x] `memory-bank/bolts/research-gateway-self-hosted-backends/vc-03-implementation-notes.md` - this document.

## Decisions

- **Local-only guard**: literal IP hosts are checked at construction; for names the resolved address is checked at dial time by a dialer control function; `AllowPublic` disables both checks.
- **Error text**: status errors carry only the status code, never the response body; configuration errors do not echo the URL, so credentials are not leaked.
- **Health mapping**: a non-JSON answer or HTTP 403 is misconfigured with a message naming `search.formats` and json; other statuses are error; transport failures are unreachable.
- **Body cap**: 4 MiB; a larger answer returns the new sentinel `ErrResponseTooLarge`; a read failure (truncated body, timeout) is returned wrapped with the original error. Neither is `ErrBadResponse`, so `Check` reports them as error or unreachable, not misconfigured; only malformed JSON stays `ErrBadResponse`.
- **Classes**: paper uses category science, every other class uses general.
- **Limit**: a non-positive limit means no cap; results without an absolute http(s) URL are dropped before the cap is applied.
- **Extraction host names**: resolved in the extractor (round 1 fix), in addition to the dial-time check of the fetcher.
- **Retry-After**: only the seconds form is read; other values give zero; values above 24 hours (including int64 overflow of the duration) are capped to 24 hours.

## Deviations

- `errors.go` removed and its content moved to `searxng.go` (coverage of changed lines). Wiring into `internal/research/module.go` and the config loader is not done, as planned.

- Fix round 1: `local_extract.go` (name resolution of the final URL) and `searxng.go` (`ErrResponseTooLarge`, body read error handling, Retry-After cap) changed; no new dependencies.

## Conflicts Raised

None

## Green Gate

- Last green report: not produced in this phase
- Attempts in this round: 1

## Dependencies Added

None

## Developer Notes

`gofumpt` and `goimports` are not installed in this environment; formatting was checked with `gofmt` and the project linter.
