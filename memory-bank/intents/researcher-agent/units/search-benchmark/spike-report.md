---
stage: document
bolt: search-benchmark-harness
created: 2026-10-09T12:57:41Z
---

## Spike Report: search benchmark harness

### Summary
A reproducible benchmark is ready for the decision runs: a verified question set (39 questions), a standalone Go module `bench/search/` with clients for all candidates, and a documented scoring method with a file-based exchange for synthesis and judging. No paid benchmark run was executed.

### Key Findings
1. The question set covers web 10, docs 10, code 9, papers 10; every class has version, recent, comparison and authoritative questions; all 39 references were verified by the developer on 2026-10-09 (one answer corrected: `code-07`).
2. Fourteen candidates have clients (SearXNG, Tavily, Exa, Brave Search, Perplexity Sonar, Serper, Jina search, Firecrawl search, GitHub Search, arXiv, OpenAlex, Semantic Scholar, Context7 and DeepWiki over MCP); built-in `WebSearch`/`WebFetch` are read from capture files and marked `reference-only`.
3. A zero-key run against recorded fixtures yields exclusion records for the eight keyed candidates (Tavily, Exa, Brave, Perplexity, Serper, Jina, Firecrawl, GitHub) and results for the keyless ones.
4. The harness holds no model credentials: export writes judging batches, prompts and rubric; import validates verdicts (schema, ids, 0-3 range, prompt hash, one model pair) and rewrites an identical `scores.jsonl` on re-import.
5. Citation correctness is automatic (fetch of the first 5 URLs, share of pages containing at least 50 % of the evidence terms); the human spot-check samples at least 20 % per class and computes exact and within-one agreement against an 80 % threshold.
6. Findings that affect the runs: GitHub code search needs a token; Semantic Scholar's public tier answered HTTP 429 on a single probe; the MCP specification revision 2026-07-28 removes the `initialize` handshake, so the MCP client works with and without it; Jina and Firecrawl are measured through their search endpoints.

### Recommendation
**Recommended Approach**: run the decision bolt with this harness unchanged except for provider drift found while recording live fixtures.

**Rationale**: all stories' acceptance criteria are covered by unit tests without network; the remaining uncertainty is provider behavior under real keys, which only the decision runs can resolve.

### Implementation Estimate

- **Live fixture recording and parser fixes for keyed providers**: Effort: 2-4h - Confidence: M
- **Built-in tool capture session (WebSearch/WebFetch)**: Effort: 1-2h - Confidence: M
- **Synthesis and judging sessions (one model pair, batches of 20)**: Effort: 2-3h - Confidence: M
- **Human spot-check review (at least 20 % per class)**: Effort: 1-2h - Confidence: H

### Risks to Monitor

- **Provider API drift, rate limits (Semantic Scholar, arXiv)**: Mitigation: throttling, one retry on 429, errors recorded, rerun of one provider.
- **Context7 tool names or arguments change**: Mitigation: tool names are constants in `mcpcandidates.go`; adjust after the first live call.
- **Cost estimates differ from invoices**: Mitigation: provider-reported cost where available, `-budget` guard, reconciliation in the decision report.
- **Judge agreement below 80 %**: Mitigation: revise the rubric and rescore before the decision.
- **Facts change between verification and the run**: Mitigation: re-verify `recent` and latest-version questions and advance `as_of` before running.

### Suggested Next Steps
1. Decision bolt: agree the budget and provide trial keys through environment variables; start a SearXNG instance for the free web baseline.
2. Re-record fixtures for keyed providers from the first live calls and fix parsers where shapes differ.
3. Produce built-in tool captures for all questions in a scripted client session.
4. Run per class in parallel, export, run synthesis and judging sessions (Opus judge), import, sample, review, summarize.
5. Write the tool decision report from the summary.

### Artifacts to Archive
- [x] Harness code (kept, not throwaway): `bench/search/`
- [x] Research notes: `memory-bank/intents/researcher-agent/units/search-benchmark/spike-exploration.md`
- [x] Question set: `memory-bank/intents/researcher-agent/research/benchmark/questions/`
- [x] Method: `memory-bank/intents/researcher-agent/research/benchmark/method.md`
- [x] Reference checklist: `memory-bank/intents/researcher-agent/research/benchmark/reference-checklist.md`


---
stage: document
bolt: search-benchmark-decision
created: 2026-10-11T00:00:00Z
---

## Spike Report: free search tool decision

### Summary
Full report: `intents/researcher-agent/research/search-tool-decision.md`.

### Key Findings
1. DeepWiki leads docs (91.7 pp) and code (55.6 pp) for repository-scoped questions; Context7 is second for docs by citation correctness.
2. SearXNG is the web baseline (66.7 pp, p95 1.4 s); no self-hosted extraction backend beats local extraction by 10 pp.
3. arXiv leads papers (33.3 pp) but the class stays below 50 %: documented gap.

### Recommendation
**Recommended Approach**: web: searxng; docs: deepwiki, context7, searxng; code: deepwiki, github-search; papers: arxiv, searxng; local extraction by default; no Crawl4AI or Firecrawl adapters in the first release.

**Rationale**: decision rule of 10 pp applied per class with operational weight listed.

### Implementation Estimate

- **keyless adapters (arxiv, deepwiki, context7, github-search)**: Effort: bolt research-gateway-keyless-providers - Confidence: M
- **searxng adapter and local extraction**: Effort: bolt research-gateway-self-hosted-backends - Confidence: M

### Risks to Monitor

- **Papers class gap**: Mitigation: title or identifier queries in the agent definition.

### Suggested Next Steps
1. Run bolts research-gateway-keyless-providers and research-gateway-self-hosted-backends with the adapter list of the report.

### Artifacts to Archive
- [x] Research notes: `intents/researcher-agent/research/benchmark/results/20261010T173330Z-dac3ad/`
