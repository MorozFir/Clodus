---
stage: explore
bolt: search-benchmark-harness
created: 2026-10-09T15:00:00Z
time_box: 8h
---

## Spike Exploration: search benchmark harness

### Research Questions
1. Which questions give a verifiable ground truth per source class, including facts newer than 6 months?
2. Can every candidate be driven by a minimal client without vendor SDKs?
3. How is a run reproduced offline (recorded fixtures) while the decision run uses live providers?
4. How are citations checked automatically and what limits that check?
5. How is judge quality controlled without model credentials in the harness?

### Options Investigated

- **Vendor SDKs per candidate**: Pros: less request code. Cons: many dependencies, uneven retry and cost reporting. Rejected.
- **Minimal HTTP clients plus a small MCP client over Streamable HTTP (chosen)**: Pros: one retry/limit/hash path for all candidates, no dependencies besides YAML. Cons: provider API drift must be tracked.
- **Official MCP Go SDK for Context7 and DeepWiki**: Pros: protocol coverage. Cons: heavy for two tool calls. The 2026-07-28 revision removes the `initialize` handshake, so the client tolerates servers with and without it.
- **Judge endpoint inside the harness**: rejected by the developer; replaced by file export of judging batches and import of verdicts produced in client sessions with one model and one prompt, validated by schema and prompt hash.
- **Citation check by exact snippet match**: Cons: snippets are rewritten by tools. Chosen instead: evidence terms of the question must appear in the fetched page; snippet match is stored as a diagnostic.
- **Replay by recorded provider responses (chosen)**: HTTP transport that serves `testdata/fixtures/<candidate>/` keeps the full request path under test without network.

### Prototype Notes
- `bench/search/` is a standalone module: `question` (YAML set), `provider` (14 candidates, capture reader, MCP client, replay transport), `harness` (run, exclusions, budget, throttling), `score` (judging export, verdict import, citations, sheet, agreement, summary), `cmd/bench` (CLI).
- Fixtures for arXiv and OpenAlex are real recorded responses; others follow the documented response shapes and must be re-recorded with keys during the decision bolt.
- Live facts verified while writing the set: latest Go release, Node.js LTS, Linux kernel, GitHub releases of cobra, qdrant, go-sdk, golangci-lint, MCP specification revision list, arXiv version counts.
- A check of the ncruces/go-sqlite3 README showed that it now uses wasm2go, not wazero: question `code-07` was written from the current README, not from memory.

### Assumptions Tested

- **Every keyless candidate can run without credentials**: Valid: yes for SearXNG (self-hosted), arXiv, OpenAlex, DeepWiki; partly for Semantic Scholar (public tier returned HTTP 429 on a single call, a key or backoff is needed for a full run) - Evidence: live probe during exploration.
- **GitHub code search is keyless**: Valid: no, the endpoint requires a token - Evidence: API documentation; candidate marked as keyed.
- **Jina and Firecrawl are fetch-only**: Valid: no, both have search endpoints, so they run as search candidates - Evidence: API documentation.

### Risks Identified

- **Reference answers drift (releases, latest versions)**: Likelihood: H - Impact: M - Mitigation: `as_of` per question, re-verification before the decision run.
- **Judge bias or low agreement**: Likelihood: M - Impact: H - Mitigation: 20 % human spot-check, 80 % agreement threshold, rubric revision.
- **Provider API drift or rate limits (Semantic Scholar, arXiv)**: Likelihood: M - Impact: M - Mitigation: throttling per candidate, one retry on 429, errors recorded.
- **Citation check fails on script-rendered pages**: Likelihood: M - Impact: M - Mitigation: raw GitHub rewrite, spot-check review.
- **Cost estimates differ from invoices**: Likelihood: M - Impact: L - Mitigation: provider-reported cost where available, budget guard in the run, reconciliation in the decision bolt.
