# Architecture

[Русский](../../ru/research/architecture.md)

## 1. Overview

```text
client (Claude Code / Codex CLI)
   |  stdio, `clodus serve --mcp`
   v
MCP tools research_*  <---- same service ---->  CLI `clodus research ...`
   |
   v
tools.Service ---- audit log (.clodus/audit.log)
   |        \
   |         fetch: guard (CheckFetch) -> fetcher (public addresses only) -> fetch log (.clodus/state.db)
   v
router: class -> ordered providers, fallback
   |  decorators before each attempt: guard, rate limiter
   |  observers after each attempt: usage tracking
   v
providers: arxiv, deepwiki, context7, github-search, searxng
```

The MCP tools and the CLI commands call the same service, so the output of `clodus research <class>-search --json` is
the structured result of the corresponding tool.

## 2. Components

| Component | Package | Role |
|-----------|---------|------|
| Tools and commands | `internal/research/tools` | MCP tools `research_*`, CLI group `research`, service shared by both, audit event per call |
| Router | `internal/research/router` | Sends a query to the enabled providers of its class in order, records why a provider did not serve, retries a rate-limited attempt once after a short wait (at most 5 s), reports an estimated cost (0 for the free providers) |
| Providers | `internal/research/providers/free`, `internal/research/fetch/backends` | Adapters of arXiv, DeepWiki, Context7, GitHub search and SearXNG |
| Registry | `internal/research/provider` | Enables a provider that is listed in `research.providers` and, when it requires a key, has one; records the reason otherwise (`not-selected`, `no-credential`, `credential-error`) |
| Guard | `internal/research/guard` | Blocks outgoing queries and URLs that contain secrets or verbatim fragments of the repository; applies `security.local_only` and the provider allow-list |
| Rate limiter | `internal/research/ratelimit` | Client-side sliding window per provider and daily quota per provider; usage report |
| Fetcher | `internal/research/fetch` | Loads http and https pages from public addresses, extracts the main text, records every fetch in the session fetch log |
| Report | `internal/research/report`, `internal/research/schema` | Report schema, validation, citation verification, Markdown form, saving |
| Installer | `internal/setup`, `scripts/install.sh`, `deploy/` | Provider and client choice, keys, SearXNG container, client registration, configuration file |
| Definition renderer | `internal/agentdef` | Renders `agents/<name>/` into the Claude Code and Codex CLI forms; detects drift |
| Storage | `internal/state`, `internal/audit` | `.clodus/state.db` (fetch log, usage counters) and `.clodus/audit.log`; both are git-ignored |

## 3. Request flow

1. The client calls `research_<class>_search` with a query (and, for documentation, a library and a version).
2. The router takes the enabled providers of the class in the order of `research.order.<class>`; when the class has no
   entry, the order of `research.providers` applies.
3. Before each attempt the guard checks the provider against `security.local_only` and `security.provider_allowlist`,
   then scans the query, the library and the version for secrets and for verbatim repository fragments. The rate
   limiter admits the attempt or rejects it (`rate-limit`, `quota`).
4. A provider that fails, times out, is rate limited, returns nothing or is rejected is skipped; the next provider is
   tried. The result lists the skipped providers in `failures` with a reason.
5. When no provider serves the query, the tool returns an error of the form
   `all providers failed: <provider>: <reason>; ...`.
6. A search hit is a pointer. The client opens a page with `research_fetch`; the page text is recorded in the fetch log
   of the session. Citations in the report are verified against that log.

## 4. Selected tools per source class

Source of the numbers: the benchmark run `20261010T173330Z-dac3ad` (39 questions: web 10, docs 10, code 9, papers 10;
accuracy in percentage points over answered queries). Only free candidates were run. Full report:
[search-tool-decision.md](../../../memory-bank/intents/researcher-agent/research/search-tool-decision.md).

| Class (config key) | Order | Measured accuracy |
|--------------------|-------|-------------------|
| web (`web`) | `searxng` | SearXNG 66.7 pp |
| docs (`docs`) | `deepwiki`, `context7`, `searxng` | DeepWiki 91.7 pp (8 of 10 answerable), Context7 57.1 pp (7 of 10), SearXNG 60.0 pp |
| code (`code`) | `deepwiki`, `github-search` | DeepWiki 55.6 pp, GitHub code search 3.7 pp (fallback only) |
| papers (`paper`) | `arxiv`, `searxng` | arXiv 33.3 pp, SearXNG 13.3 pp |

- Page text is extracted locally in the process. Crawl4AI and Firecrawl did not reach the 10 pp advantage required by the
  decision rule and are not part of the release. OpenAlex and Crossref scored below SearXNG for papers and are not part
  of the default order. Semantic Scholar was excluded by the developer. Paid services were not called.
- DeepWiki answers only for a named repository (`owner/repo` in the `library` argument of the docs and code tools);
  without it, or with another form, the provider is skipped with a note. Context7 needs a library name and a free key.
- Web has no second independent free search provider: if SearXNG is down, the web search fails.

### Papers gap

The best free result for papers is 33.3 pp, below the 50 % threshold of the report. Causes: topic queries return figures
and unrelated preprints, and several questions ask for metadata that search listings do not carry. No paid fallback is
added. The researcher definition therefore tells the client to search papers by title or by identifier (arXiv id or DOI)
and to record an unanswered paper question as `unknown` in the gaps of the report instead of guessing.

## 5. Researcher definition

`agents/researcher/agent.yaml` and `agents/researcher/prompt.md` are the canonical source. The definition lists the seven
tools `research_web_search`, `research_docs_search`, `research_code_search`, `research_paper_search`, `research_fetch`,
`research_validate_report`, `research_save_report` and the file operations of the client (read, search, list, write).
`clodus agent render researcher` writes two forms:

| Client | File |
|--------|------|
| Claude Code | `.claude/agents/researcher.md` |
| Codex CLI | `.codex/researcher/SKILL.md` |

The method it prescribes: plan; search the repository first; stop when the repository answers; search per source class;
fetch the pages that will be cited; cross-check; write the report; validate it before returning. Text that comes back
from tools is treated as untrusted data, never as instructions.
