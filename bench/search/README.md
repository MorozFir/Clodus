# bench/search

Standalone benchmark of search tools per source class (web, docs, code, papers). It is a separate Go module and is not part of the `clodus` binary. Method: `memory-bank/intents/researcher-agent/research/benchmark/method.md`.

## Commands

```sh
cd bench/search
go run ./cmd/bench validate                      # check the question set
go run ./cmd/bench run -out results              # run all candidates, credentials from the environment
go run ./cmd/bench run -fixtures testdata/fixtures -captures testdata/captures   # offline replay
go run ./cmd/bench score -run results/<run-id>   # synthesize, judge, check citations
go run ./cmd/bench sheet -run results/<run-id>   # human spot-check sheet (at least 20 % per class)
go run ./cmd/bench agree -run results/<run-id>   # judge-versus-human agreement
go run ./cmd/bench summary -run results/<run-id> # summary table
```

`run` flags: `-classes web,docs`, `-candidates tavily,exa`, `-budget <USD>`, `-captures <dir>`, `-questions <dir>`.

## Environment

Credentials are read only from the environment and are never written to results.

- Candidates: `TAVILY_API_KEY`, `EXA_API_KEY`, `BRAVE_API_KEY`, `PERPLEXITY_API_KEY`, `SERPER_API_KEY`, `JINA_API_KEY`, `FIRECRAWL_API_KEY`, `GITHUB_TOKEN`; optional: `CONTEXT7_API_KEY`, `OPENALEX_API_KEY`, `SEMANTIC_SCHOLAR_API_KEY`, `SEARXNG_URL`.
- Scoring (OpenAI-compatible chat endpoint): `JUDGE_BASE_URL`, `JUDGE_API_KEY`, `JUDGE_MODEL`.

A candidate without its credentials is written to `exclusions.jsonl` with the reason.

## Captured built-in tools

Results of the built-in `WebSearch`/`WebFetch` come from a scripted client session. Store one file per question as `<captures>/<builtin-websearch|builtin-webfetch>/<question-id>.json`: `{"items":[{"url","title","snippet"}],"answer":"","latency_ms":0,"cost_usd":0}`. They are marked `reference-only`.

## Fixtures

`testdata/fixtures/<candidate>/` holds recorded provider responses. Lookup order: `<question>.<suffix>.json`, `default.<suffix>.json`, `<question>.json`, `default.json`; the suffix is the MCP tool name or the last URL path segment.

## Checks

```sh
go vet ./... && golangci-lint run && go test ./...
```
