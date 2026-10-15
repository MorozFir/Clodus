# bench/search

Standalone benchmark of search tools per source class (web, docs, code, papers). It is a separate Go module and is not part of the `clodus` binary. Method: `memory-bank/intents/researcher-agent/research/benchmark/method.md`.

## Commands

```sh
cd bench/search
go run ./cmd/bench validate                      # check the question set
go run ./cmd/bench run -out results              # run all candidates, credentials from the environment
go run ./cmd/bench run -fixtures testdata/fixtures -captures testdata/captures   # offline replay
go run ./cmd/bench export -run results/<run-id>  # judging batches, prompts and rubric
go run ./cmd/bench citations -run results/<run-id> # fetch returned URLs, check evidence
go run ./cmd/bench import -run results/<run-id>  # validate and ingest verdict files, write scores
go run ./cmd/bench sheet -run results/<run-id>   # human spot-check sheet (at least 20 % per class)
go run ./cmd/bench agree -run results/<run-id>   # judge-versus-human agreement
go run ./cmd/bench audit -run results/<run-id>   # request log: paid calls and rates
go run ./cmd/bench summary -run results/<run-id> # summary table
```

`run` flags: `-classes web,docs`, `-candidates tavily,exa`, `-budget <USD>`, `-captures <dir>`, `-questions <dir>`.

## Environment

Credentials are read only from the environment and are never written to results.

- Free keys: `GITHUB_TOKEN` (from `gh auth token`), `CONTEXT7_API_KEY`, `OPENALEX_API_KEY` (optional), `CROSSREF_MAILTO` (optional). Service addresses: `SEARXNG_URL`, `CRAWL4AI_URL`, `FIRECRAWL_URL`. Paid clients (Tavily, Exa, Brave, Perplexity, Serper, Jina) are excluded with reason `out-of-scope-paid`, Semantic Scholar with `excluded-by-developer`.
- Scoring needs no model credentials: synthesis and judging happen outside the harness (see below).

A candidate without its credentials is written to `exclusions.jsonl` with the reason.

## Scoring exchange

`export` writes `<run>/judging/`: `batches/batch-NNN.jsonl` (question, reference answer and sources, tool results), `synthesis-prompt.md`, `judge-rubric.md`, `verdict-format.md` and `manifest.json` with the prompt hash. Verdicts produced outside the harness go to `<run>/judging/verdicts/*.jsonl`, one JSON object per item (`bench-verdict/v1`: item id, synthesized answer, accuracy and freshness 0-3, rationale, synthesis and judge model ids, prompt hash). `import` rejects unknown item ids, values outside 0-3, a prompt hash that differs from the export, conflicting duplicates and more than one model pair per run; re-importing the same files rewrites an identical `scores.jsonl`. Items without a verdict fail the import unless `-partial` is given.

## Captured built-in tools

Results of the built-in `WebSearch`/`WebFetch` come from a scripted client session. Store one file per question as `<captures>/<builtin-websearch|builtin-webfetch>/<question-id>.json`: `{"items":[{"url","title","snippet"}],"answer":"","latency_ms":0,"cost_usd":0}`. They are marked `reference-only`.

## Fixtures

`testdata/fixtures/<candidate>/` holds recorded provider responses. Lookup order: `<question>.<suffix>.json`, `default.<suffix>.json`, `<question>.json`, `default.json`; the suffix is the MCP tool name or the last URL path segment.

## Checks

```sh
go vet ./... && golangci-lint run && go test ./...
```

## Local services

`deploy/compose.yaml` starts SearXNG (JSON enabled), Crawl4AI and self-hosted Firecrawl (separate containers built from a pinned tag; AGPL code is not copied). Ports are bound to `127.0.0.1`; the Docker network is `10.233.200.0/24`.

```sh
docker compose -f deploy/compose.yaml up -d --build --wait
export SEARXNG_URL=http://127.0.0.1:18080 CRAWL4AI_URL=http://127.0.0.1:11235 FIRECRAWL_URL=http://127.0.0.1:13002
docker compose -f deploy/compose.yaml down
```

## Request log

A live run writes `<run>/requests.jsonl` (host, path, candidate, status; the query string is never stored). The transport refuses calls to paid hosts before they are sent. `audit` checks that no paid call was made and that request rates stay within the published limits (`internal/provider/audit.go`), and writes `audit.json`.
