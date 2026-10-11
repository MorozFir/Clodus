---
intent: researcher-agent
unit: search-benchmark
bolt: search-benchmark-harness
stories: [benchmark-question-set, benchmark-harness, benchmark-scoring]
created: 2026-10-09
---

# Benchmark scoring method

## 1. Scope

Each candidate search tool is run on every applicable question of the fixed set; every result is scored on five
metrics. Implementation: `bench/search/` (Go module `github.com/MorozFir/clodus/bench/search`). Question set:
`research/benchmark/questions/*.yaml`.

## 2. Question set

- Classes: `web`, `docs`, `code`, `papers`; at least 8 questions per class (currently 10, 10, 9, 10).
- Every class contains the kinds `version`, `recent` (newer than 6 months before `as_of`), `comparison` and `authoritative`.
- Fields: `id`, `class`, `kind`, `question`, `reference_answer`, `evidence_terms`, `reference_sources[].url`, `as_of`,
  `verified_by`; optional `repo` (owner/name scope hint used only by repository-scoped candidates).
- `as_of` is the date at which the reference answer was true. Facts that change over time (releases, latest
  versions) are re-verified and `as_of` is advanced before every run; stale questions are replaced, not edited silently.
- `verified_by` is set once the developer has opened each reference source and confirmed that it supports the
  reference answer; all 39 questions were verified on 2026-10-09 (`reference-checklist.md`; `code-07` after a correction).
  A test fails when a question is unverified. Sources may carry their own `evidence_terms`, which override the
  item-level terms when the returned URL equals that source.

## 3. Raw results

The harness writes to `<out>/<run-id>/`:

- `results.jsonl`: one record per candidate and question (`bench-result/v1`): query, items (URL, title, snippet),
  tool-provided answer, SHA-256 of the raw response, truncation flag, latency, cost, attempts, `reference_only`.
- `exclusions.jsonl`: one record per candidate and class (or question) that was not run, with a reason:
  missing credentials, not applicable to the class, no repository scope, no capture, budget exhausted.
- `manifest.json`: run id, classes, candidates, counters, estimated cost, SHA-256 of the question set.

Costs are static per-query estimates (flagged in code) unless the provider reports the real cost (Exa, Perplexity,
OpenAlex); the decision run reconciles them with provider invoices. Built-in `WebSearch`/`WebFetch` results come from
a scripted client session stored as capture files and are marked `reference-only`: they are scored and reported but are
never selected as a provider.

## 4. Metrics

All metrics are computed per result, then aggregated per candidate and class.

### 4.1 Accuracy and completeness (0-3)

The harness holds no model credentials. Scoring is a file exchange (Section 4.6): a model synthesizes an answer from
the numbered tool results (title, URL, snippet, and the tool-provided summary if the tool returns one) with one fixed
prompt for every tool, so only the tool varies; a judge model rates the synthesized answer against the reference
answer on the rubric below. One synthesis model and one judge model are used for a whole run (the judge is Opus; ids are recorded).

- 3: matches the reference answer completely and correctly.
- 2: correct, misses a secondary detail.
- 1: partly correct or vague.
- 0: wrong, contradictory, missing, or states that the answer is unknown.

Rubric clarification (from the spot-check of run `20261010T173330Z-dac3ad`, applies to later runs): score only what the question asks. A detail of the reference answer that the question does not ask for must not lower the score. The run above was judged without this clause; the two resulting disagreements were resolved by the developer.

A rationale per item is stored in `scores.jsonl`. A result with no items and no answer is scored 0 without judging
(`no-results`) and is not exported.

### 4.2 Citation correctness (0-1)

For the first 5 distinct returned URLs, the page is fetched (GitHub `blob` URLs are read from the raw file). A URL is
**supporting** when the fetched page, after markup removal, entity decoding, lowercasing and whitespace collapse,
contains at least 50 % of the question's `evidence_terms`. The score is the share of supporting URLs among checked ones
(0 when nothing was returned). Whether the returned snippet appears in the page is stored as a diagnostic
(`snippet_found`) but does not change the score. Known limit: pages rendered by scripts may fail the check; such cases are
visible in the spot-check.

### 4.3 Freshness (0-3)

Rated by the judge in the same call as accuracy, relative to `as_of`:
3 = reflects the state at `as_of`; 2 = slightly outdated, not misleading; 1 = outdated in a way that changes the
answer; 0 = no usable time information or wrong period.

### 4.4 Cost per query (USD)

Mean of the per-query cost over all queries of the candidate in the class (failed calls cost 0). Synthesis and
judging costs are not charged to tools.

### 4.5 Latency

p95 of the measured wall-clock latency of successful calls, nearest-rank method. Captured sessions use the recorded latency.

### 4.6 Scoring exchange

- `bench export` writes `<run>/judging/`: `batches/*.jsonl` (one `bench-judge-item/v1` per successful result with
  items: question, `as_of`, reference answer and sources, tool items, tool answer), `synthesis-prompt.md`,
  `judge-rubric.md`, `verdict-format.md`, and `manifest.json` carrying the SHA-256 of prompts and rubric.
- Verdicts are produced outside the harness by client-session workers and stored as `judging/verdicts/*.jsonl`
  (`bench-verdict/v1`: item id, synthesized answer, accuracy, freshness, rationale, synthesis model, judge model, prompts hash).
- `bench citations` runs the automatic citation check (4.2) into `citations.jsonl`.
- `bench import` validates and ingests verdicts into `scores.jsonl`. It rejects: unknown item ids (including items
  that need no judging), values outside 0-3, empty rationale or answer, a prompts hash that differs from the export,
  conflicting duplicate verdicts, more than one (synthesis, judge) model pair, and missing verdicts (unless `-partial`).
  Re-importing the same files rewrites a byte-identical `scores.jsonl`.

## 5. Human spot-check

`bench sheet` samples ceil(20 %) of the judged results (status `scored`) per class (minimum 1), deterministically by SHA-256 of
`seed|candidate/question` (seed defaults to the run id), and writes `spotcheck.csv` with the question, reference
answer, synthesized answer, judge score and rationale, and empty columns `human_accuracy` (0-3) and `human_notes`.

After review, `bench agree` writes `agreement.json`: per class and overall, the exact-match rate
(`human_accuracy == judge_accuracy`) and the within-one rate. The threshold is **80 % exact agreement**. Below the
threshold the rubric is revised and the run rescored before the decision (story `benchmark-scoring`, edge cases).

## 6. Aggregation

`bench summary` writes `summary.json`, `summary.csv` and `summary.md`: per candidate and class, queries, errors,
mean accuracy, mean citation correctness, mean freshness, cost per query and p95 latency, plus the exclusion list.

## 7. Candidate matrix

- Keyed: Tavily, Exa, Brave Search, Perplexity Sonar, Serper, Jina (search endpoint), Firecrawl (search endpoint),
  GitHub Search (token required for code search).
- Keyless or optional key: SearXNG (self-hosted URL, default `http://localhost:8080`), arXiv, OpenAlex,
  Semantic Scholar, Context7 (MCP, optional key), DeepWiki (MCP, questions with `repo` only).
- Reference-only captures: built-in `WebSearch`, `WebFetch`.
- Candidates without credentials are excluded with a recorded reason; classes a candidate does not serve are excluded
  as not applicable.

## 8. Limits and bias

- Natural-language questions are sent unchanged to general search APIs; GitHub, arXiv and Semantic Scholar receive
  extracted keywords because their query syntax is keyword-based.
- Context7 resolves the library from the question text; DeepWiki receives the `repo` hint, so it has an input
  advantage that is reported alongside its results.
- The synthesizing and judging models are the same for all tools; their ids are recorded in every score.
