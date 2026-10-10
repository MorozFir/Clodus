---
id: search-tool-decision
intent: researcher-agent
unit: search-benchmark
bolt: search-benchmark-decision
run: 20261010T173330Z-dac3ad
created: 2026-10-11
status: draft-for-review
---

# Search tool decision (free candidates only)

## 1. Scope and method

- Scope (developer decisions 2026-10-10, requirements clarifications 12-15): free search only. Eligible: self-hosted SearXNG, Crawl4AI, Firecrawl self-hosted, local extraction; free public APIs arXiv, OpenAlex, Crossref, GitHub API, DeepWiki, Context7 free tier. Built-in WebSearch/WebFetch are reference-only and have no captures in this run. Tavily, Exa, Brave, Perplexity, Serper, Jina and hosted Firecrawl are excluded (`out-of-scope-paid`); Semantic Scholar is excluded (`excluded-by-developer`).
- Question set: 39 questions (web 10, docs 10, code 9, papers 10), method in `research/benchmark/method.md`. Run directory: `research/benchmark/results/20261010T173330Z-dac3ad/`.
- Scoring: one synthesis model and one prompt for every tool (sonnet, claude-sonnet-5-5); one judge (opus, claude-opus-5-5); accuracy and freshness 0-3, citation correctness 0-1 from the automatic citation check of returned URLs. Prompt hash `0fa50d63c4d7ec63aa9d419f3cdb2b507385f4ef52751fb4f5d65db1cd7383ce`.
- Human spot-check: 35 of 171 judged results (20 % per class, minimum met in each class), re-scored against the verified references. Exact agreement 33/35 = **94 %** (code 6/6, docs 11/13, papers 8/8, web 8/8), within one point 100 %, threshold 80 % met, no rescoring. The two disagreements (deepwiki/docs-07, crawl4ai/docs-09) were cases where the judge lowered the score for a reference detail the question did not ask; the developer resolved them to 3. The clarification "score only what the question asks" is added to `method.md` for later runs. Judge scores in this run are used as imported; the two items count as judge under-scores (effect on means: docs deepwiki -0.125, docs crawl4ai -0.1).
- Compliance: 373 requests, 0 paid calls, 0 blocked calls (`audit.json`). Request rates stayed within the published limits (section 7).
- Accuracy in percentage points (pp) below is mean accuracy / 3 × 100, over answered queries. Coverage is answered queries over applicable questions.

## 2. Decision rule

A public API is chosen over the best self-hosted candidate of its class only with at least 10 pp advantage on accuracy or citation correctness. Self-hosted candidates are compared with each other on all metrics and operational weight. A class has a **gap** when the best free candidate stays below 50 % accuracy (threshold proposed by this report; the method defines none).

## 3. Decision matrix per class

Columns: accuracy (0-3 and pp), coverage, citation correctness (0-1), freshness (0-3), p95 latency of successful calls, errors.

### 3.1 web (10 questions)

- **searxng** (self-hosted, search): accuracy 2.00 (66.7 pp), coverage 10/10, citation 0.36, freshness 2.30, p95 1.4 s, 0 errors.
- **firecrawl** (self-hosted, search + scrape): 2.20 (73.3 pp), 10/10, citation 0.46, freshness 2.40, p95 16.4 s, 0 errors.
- **local-extract** (SearXNG results + local page extraction): 2.00 (66.7 pp), 10/10, citation 0.42, freshness 2.30, p95 10.2 s, 0 errors.
- **crawl4ai** (self-hosted, SearXNG results + render/extract): 1.90 (63.3 pp), 10/10, citation 0.46, freshness 2.10, p95 11.6 s, 0 errors.
- No eligible public API exists for this class. Free baseline: SearXNG.

Findings: all four are within 10 pp on accuracy (63-73 pp). Firecrawl leads by 6.7 pp over SearXNG at 12 times the latency and a much heavier deployment, so SearXNG is the search default. Extraction adds no measurable accuracy over snippets alone (local 2.00 vs SearXNG 2.00), only citation correctness (+6 pp on a small sample).

### 3.2 docs (10 questions)

- **deepwiki** (public API): 2.75 (91.7 pp), coverage 8/10 (2 questions have no repository scope), citation 0.00 (only 2 results with checkable URLs), freshness 3.00, p95 13.2 s, 0 errors.
- **context7** (public API, free key): 1.71 (57.1 pp), coverage 7/10 (3 queries returned "no documentation matched"), citation 0.81, freshness 2.43, p95 5.4 s, 3 no-match errors.
- **searxng**: 1.80 (60.0 pp), 10/10, citation 0.58, freshness 2.30, p95 1.9 s.
- **local-extract**: 1.40 (46.7 pp), 10/10, citation 0.56, freshness 2.20, p95 13.5 s.
- **crawl4ai**: 1.30 (43.3 pp), 10/10, citation 0.46, freshness 2.10, p95 15.9 s.
- **firecrawl**: 1.00 (33.3 pp), 10/10, citation 0.51, freshness 1.60, p95 16.7 s.
- **github-search** (public API, code search): 0.89 (29.6 pp), 9/10 (one 503 from GitHub, "too many shards failed"), citation 0.64, freshness 1.11, p95 9.9 s.

Rule check against the best self-hosted candidate (SearXNG, 60.0 pp, citation 0.58): DeepWiki +31.7 pp accuracy, selected. Context7 is -2.9 pp on accuracy but +23 pp on citation correctness, selected as second choice for library documentation (it only answers when the library is indexed). GitHub search fails the rule (-30 pp accuracy, +6 pp citation).

### 3.3 code (9 questions)

- **deepwiki**: 1.67 (55.6 pp), coverage 9/9, citation 0.00 (2 checkable results), freshness 1.78, p95 11.6 s, 0 errors.
- **github-search**: 0.11 (3.7 pp), 9/9, citation 0.21, freshness 0.22, p95 6.4 s, 0 errors.
- **searxng**: 0.00 (0 pp), 9/9, citation 0.00, freshness 0.00, p95 2.5 s, 0 errors.

Rule check: DeepWiki beats the best self-hosted candidate (SearXNG, 0 pp) by 55.6 pp. GitHub code search returns file matches by keyword and loses on accuracy; it is kept only as a fallback for repository-scoped lookups when DeepWiki is down (+3.7 pp over SearXNG, below the 10 pp rule on accuracy, +21 pp on citation, qualifies on citation).

### 3.4 papers (10 questions)

- **arxiv** (public API): 1.00 (33.3 pp), 10/10, citation 0.10, freshness 1.80, p95 1.4 s, 0 errors.
- **searxng**: 0.40 (13.3 pp), 10/10, citation 0.08, freshness 0.90, p95 5.0 s.
- **openalex** (public API, free key): 0.20 (6.7 pp), 10/10, citation 0.10, freshness 0.50, p95 1.4 s.
- **crossref** (public API): 0.10 (3.3 pp), 10/10, citation 0.02, freshness 0.30, p95 2.3 s.

Rule check: arXiv beats SearXNG by +20 pp accuracy, selected. OpenAlex (-6.7 pp) and Crossref (-10 pp) do not meet the rule and score below SearXNG.

**Gap:** the best result, 33.3 pp, is below the 50 % threshold. Causes observed: the harness builds a bag-of-keywords query from the question (at most 8-10 significant words), and Crossref and OpenAlex rank by text match, returning figures and unrelated preprints (checked manually for the Transformer question with shorter keyword sets: top Crossref hits were "Figure 9: Transformer architecture" and similar). Several questions ask for metadata that search listings do not carry (number of versions of an arXiv identifier, exact submission month of a 2026 paper). The numbers are therefore a lower bound for a gateway with model-composed title queries; this was not measured and is not claimed. No paid fallback is added. Documented as a gap for the docs and for the researcher agent definition: for papers the agent should query by title or identifier and treat unanswered paper questions as unknown.

## 4. Free baseline and primary + fallback order per class

- **web:** 1. SearXNG (+ local extraction when a page body is needed). No second independent free search provider was measured; Firecrawl search and Crawl4AI depend on SearXNG for search. Gap: single search backend, no fallback. Built-in WebSearch/WebFetch remain reference-only.
- **docs:** 1. DeepWiki (repository-scoped questions), 2. Context7 (library documentation, free key), 3. SearXNG + local extraction (everything else and misses of 1-2).
- **code:** 1. DeepWiki (repository-scoped), 2. GitHub code search (token in the process environment). SearXNG is not used for code (0 pp).
- **papers:** 1. arXiv, 2. SearXNG. OpenAlex and Crossref are not part of the default order.

## 5. Extraction backend

**Local extraction** is the default. Over SearXNG results it matches or beats the self-hosted extraction services on docs (46.7 pp against Crawl4AI 43.3 and Firecrawl 33.3) and is within 7 pp of the best on web (66.7 against Firecrawl 73.3 and Crawl4AI 63.3), with no service to run. Neither Crawl4AI nor Firecrawl reaches the 10 pp advantage over it in any class. They are not selected for the first gateway release; see section 6 for rejection reasons.

## 6. Rejected candidates

- Tavily, Exa, Brave, Perplexity, Serper, Jina, hosted Firecrawl: `out-of-scope-paid`, not called.
- Semantic Scholar: `excluded-by-developer`.
- Built-in WebSearch / WebFetch: reference-only, no captures supplied; not scored.
- Firecrawl self-hosted: best web accuracy (+6.7 pp over SearXNG, within noise of 10 questions) but the worst on docs (33.3 pp), p95 16-17 s, six containers with memory limits of 8 GB (API) and 4 GB (browser) plus Redis, RabbitMQ and Postgres, AGPL-3.0 (separate containers only). Rejected: no class advantage of 10 pp, highest operational weight.
- Crawl4AI: lower accuracy than local extraction on web (-3.4 pp) and docs (-3.4 pp), p95 11.6-15.9 s, 4.3 GB image, 1 GB shared memory, API token. Rejected for now; may return as an optional renderer for pages that need JavaScript (not measured by this question set).
- SearXNG for code: 0 pp, rejected. SearXNG for papers: kept only as second choice.
- Crossref: 3.3 pp accuracy, citation 0.02. Rejected.
- OpenAlex: 6.7 pp accuracy, below SearXNG and arXiv. Rejected as a search provider. Its metered cost is explained below.
- GitHub code search as docs provider: 29.6 pp, rejected for docs; kept as code fallback.

## 7. Rate limits and cost

Peak requests per minute observed (`audit.json`) against the published limits:

- arXiv: 10 per minute, limit 20 (one request per 3 s).
- GitHub search: 18 per minute, limit 30.
- OpenAlex: 10 per minute, limit 600; the free key carries a $1 per day allowance (response headers `x-ratelimit-limit-usd: 1`, prepaid balance 0). The adapter records `meta.cost_usd` (0.001 per query) which is the metered price charged against that allowance. The run used 10 queries (0.01 USD of the 1 USD daily allowance); actual spend is 0. The summary column shows 0.001 for that reason.
- Crossref: 10 per minute, limit 3000 (public pool).
- Context7: 40 per minute, no published limit (self-imposed 60). DeepWiki: 21 per minute, no published limit (self-imposed 60).
- Local services: 41 per minute at most, throttled by the harness (6 s pause between questions for SearXNG-backed candidates).

## 8. Operational weight of self-hosted services

- **SearXNG:** one container, image 265 MB, JSON format enabled by a mounted `settings.yml`, no state. Depends on upstream engines that rate-limit bursts (the harness spaces queries by 6 s). Low weight.
- **Crawl4AI:** one container, image 4.31 GB, 1 GB shared memory, API token. Medium weight.
- **Firecrawl self-hosted:** API, Playwright service, Redis, RabbitMQ, Postgres (images 1.1 GB, 1.36 GB, 119 MB, 215 MB, 456 MB), memory limits 8 GB and 4 GB. With all services running the benchmark host (7.4 GB RAM) went into critical memory pressure and a session command was killed. High weight.
- **Local extraction:** in-process, no service.

## 9. Adapters to implement

Bolt `research-gateway-keyless-providers`:

- `arxiv` (papers, primary).
- `deepwiki` (docs primary, code primary; repository-scoped only; requires a repository identifier, otherwise skipped).
- `context7` (docs second; free key from environment; treat "no documentation matched" as an empty result, not a provider failure).
- `github-search` (code fallback; token from the process environment only; honour the 30 per minute search limit and treat 503 as retryable).

Bolt `research-gateway-self-hosted-backends`:

- `searxng` (web primary, docs third, papers second; configurable base URL; JSON format required; health check).
- `local-extract` (default page extraction for all search backends).
- Not implemented in the first release: Crawl4AI, Firecrawl, OpenAlex, Crossref (reasons in section 6).

Provider order table (class: providers): web: searxng; docs: deepwiki, context7, searxng; code: deepwiki, github-search; papers: arxiv, searxng.

## 10. Limitations and open items

- Citation correctness is an automatic check (returned URLs fetched, evidence terms matched); DeepWiki and GitHub results often carry URLs that are not fetchable pages with the evidence text, so 0.00 for DeepWiki means "not verifiable", not "wrong". Compare citation values only within similar tool types.
- The question set has 9-10 questions per class, so differences under about 10 pp are not significant.
- Context7 returned no match for 3 of 10 docs questions (libraries not indexed); GitHub search returned one 503. The 503 was not re-run (story edge case "provider down"): only the single attempt is recorded.
- Built-in WebSearch and WebFetch were not captured, so no reference-only comparison exists.
- Papers is a gap (section 3.4). Web has no independent fallback (section 4).
- A first run attempt (`20261010T143834Z-3065c4`) was interrupted by a host restart and discarded before scoring; this run is the complete one.
