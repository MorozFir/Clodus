# Extending

[Русский](../../ru/research/extending.md)

## 1. Adding a provider

A provider is an adapter of the port `provider.Provider` in `internal/research/provider`:

```go
type Provider interface {
    Descriptor() Descriptor
    Search(ctx context.Context, q Query) (Response, error)
}
```

Steps:

1. **Descriptor.** Return a unique `ID`, the `Classes` it serves (`web`, `docs`, `code`, `paper`), `RequiresCredential`
   and `Credential` (the credential name, read from `CLODUS_<NAME>` or the keychain), `Cost` (`free` or `per-call`) and
   `SupportsVersions`. Registering two providers with one id is an error.
2. **Search.** Honor the context. Return `Item` values with `URL`, `Title`, `Snippet`; the router stamps `Provider` and
   `RetrievedAt` and caps the list at `Limit`. Return an empty response for "nothing found" (the router moves on) and an
   error for a failure. Return `provider.RateLimitError` with the delay the service asked for to get the single retry.
   Keep the query out of error texts, because third-party error texts can echo it.
3. **Local classification.** When the adapter talks to a configured service, implement `BaseURL() string` so that
   local-only mode can tell whether the provider is local.
4. **Registration.** Add the constructor to the fx module of the package with `provider.AsProvider(...)`, as the module
   in `internal/research/providers/free` does.
5. **Limit.** Add the published limit to the table in `internal/research/ratelimit/defaults.go` with its source.
6. **Setup catalog.** Add an entry to `internal/setup/catalog.go` (classes, credential kind, benchmark summary) and the
   provider to the default order of its classes, so that `clodus setup` can offer it.
7. **Configuration.** Add the id to `research.providers` and to `research.order.<class>` in `.clodus/config.yaml`.
8. **Evidence.** Run the benchmark (below) with the candidate; the decision rule needs a 10 pp advantage over the best
   self-hosted candidate of the class (or a gap in the class) to justify a new default.

Paid services stay out of scope of this release.

## 2. Rerunning the benchmark

The harness is a separate Go module in `bench/search/` (`github.com/MorozFir/clodus/bench/search`). The question set is
`memory-bank/intents/researcher-agent/research/benchmark/questions/*.yaml` (39 questions) and the scoring method is in
`memory-bank/intents/researcher-agent/research/benchmark/method.md`.

```sh
cd bench/search
go run ./cmd/bench validate                        # check the question set
go run ./cmd/bench run -out results                # run all candidates, credentials from the environment
go run ./cmd/bench export -run results/<run-id>    # judging batches, prompts and rubric
go run ./cmd/bench citations -run results/<run-id> # fetch returned URLs, check evidence
go run ./cmd/bench import -run results/<run-id>    # validate and ingest verdict files, write scores
go run ./cmd/bench sheet -run results/<run-id>     # human spot-check sheet (at least 20 % per class)
go run ./cmd/bench agree -run results/<run-id>     # judge versus human agreement, threshold 80 %
go run ./cmd/bench audit -run results/<run-id>     # request log: paid calls and rates
go run ./cmd/bench summary -run results/<run-id>   # summary table
```

Notes:

- Candidates without credentials are excluded with a recorded reason. SearXNG for the harness is started with the compose
  file of `bench/search/deploy/`.
- Accuracy and freshness are scored by a fixed synthesis prompt and a judge outside the harness; the verdict files are
  imported with `bench import`. Refresh `as_of` of time-sensitive questions before a run.
- Replay without network: `go run ./cmd/bench run -fixtures testdata/fixtures -captures testdata/captures`.
- A new decision needs a new report in the style of `search-tool-decision.md`; the setup catalog and the default order
  follow the report.

See also `bench/search/README.md`.
