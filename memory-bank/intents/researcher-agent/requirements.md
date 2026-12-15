---
intent: researcher-agent
phase: inception
status: complete
created: 2026-10-09T11:52:54.000Z
updated: 2026-10-10T13:00:00.000Z
git:
  schema: aidlc-git-state/v2
  topic_branch: null
  target_branch: dev
  topic_worktree: null
---

# Requirements: researcher-agent

## Intent Overview

Provide a researcher agent that answers technical and product questions with cited, verifiable findings, and give it
free search tools - self-hosted first, free public APIs second - selected by a measured comparison of accuracy
and justification of use. The work has two parts:
an evaluation spike that benchmarks candidate search tools and records a decision, and the construction of the agent
and its tools based on that decision. Tools are exposed through the `clodus` MCP server so that the agent and its
tools work with Claude Code and with other MCP-capable clients.

Original user requirement (translated): create a researcher agent and provide it with search tools; research which
tools are the most accurate and economical and justify their use.

Clarifications (Checkpoint 1, 2026-10-09):

1. Callers: the developer directly and other agents as a sub-agent (Inception, Construction).
2. Source classes: open web; official library/API documentation (version-aware); code and repositories (GitHub,
   issues, examples); scientific papers; internal sources (current repository, `memory-bank/`).
3. Paid APIs: optional; the system must allow adding and enabling paid providers; a keyless/free baseline must work
   without any paid key. Source code fragments are not sent to external services.
4. Candidates: built-in `WebSearch`/`WebFetch`; Tavily, Exa, Brave Search, Perplexity Sonar, Serper; Jina Reader,
   Firecrawl; Context7, DeepWiki; GitHub Search/`gh`; SearXNG; plus paper sources. The agent and tools must work not
   only with Claude Code.
5. Evaluation: fixed question set per source class; metrics: answer accuracy and completeness, citation
   correctness, freshness, monetary cost, latency. Token consumption is not a constraint.
6. Output: report returned to the caller; optional persistence to `memory-bank/research/<slug>.md`; no cache.
7. RAG, long-term memory and agent-wiki are out of scope (integration points only).
8. Success: no paid tool that is not better than the free baseline; no fabricated citations; token count irrelevant.

Clarifications (Checkpoint 2, 2026-10-09):

9. Second MCP client for the portability check: Codex CLI.
10. Self-hosted SearXNG is an option selectable in the installation script.
11. Connection of third-party tools (paid search APIs and other external providers) is selected in the
    installation script.

Scope change (2026-10-10, supersedes clarifications 3, 4, 8 and 11 where they mention paid services):

12. Only free search is used. Self-hosted services are preferred: SearXNG (web), Crawl4AI and Firecrawl
    self-hosted (page fetch and extraction), local extraction in `clodus`. Free public APIs are allowed, including
    those that need a free key: arXiv, OpenAlex, Crossref, GitHub API, DeepWiki and the Context7
    free tier. Paid plans, trials and other hosted free tiers (Tavily, Exa, Brave, Perplexity, Serper, Jina,
    hosted Firecrawl) are out of scope.
13. Semantic Scholar is excluded (developer decision 2026-10-10).
14. Cost accounting and budgets are replaced by client-side rate-limit accounting for free public APIs.
15. The installation script selects self-hosted services and free public providers
    (with optional free keys).
16. Decision report approved (2026-10-11, `research/search-tool-decision.md`): web SearXNG + local extraction; docs
    DeepWiki, Context7, SearXNG; code DeepWiki, GitHub search; papers arXiv, SearXNG (papers is a documented gap:
    best 33 pp, the agent queries papers by title or identifier and reports unanswered questions as unknown).
    Crawl4AI, Firecrawl, OpenAlex and Crossref are not in the first release.

## Business Goals

| Goal | Success Metric | Priority |
|------|----------------|----------|
| Tool choice justified by data | Decision matrix per source class backed by benchmark results stored in the repository | Must |
| Zero paid services | Every provider in the default and selectable configuration is self-hosted or a free public API | Must |
| Self-hosted first | A public API is chosen over a self-hosted candidate of the same class only by the margin defined in FR-2 | Must |
| No fabricated citations | 0 citations in benchmark reports whose URL was not fetched or whose quote is absent from the fetched content | Must |
| Client portability | Agent and tools work end-to-end in Claude Code and in at least one other MCP client | Must |
| Works without any key | Full agent run succeeds with zero credentials configured (keyless and self-hosted providers only) | Must |

---

## Functional Requirements

### FR-1: Search tool evaluation benchmark
- **Description**: A reproducible benchmark evaluates candidate tools per source class (web, docs, code, papers).
  It contains a fixed question set with reference answers and reference sources, a harness that runs each candidate
  on each applicable question, and stored raw results (queries, returned sources, timing, cost).
- **Acceptance Criteria**: at least 8 questions per external source class (32 total), each with a reference answer
  and at least one reference source; every candidate from Clarification 12 is either run or excluded with a recorded
  reason (no API access, not applicable to the class); raw results are committed under the intent's `research/`
  directory; a rerun of the harness with the same inputs produces results in the same format.
- **Priority**: Must
- **Related Stories**: benchmark-question-set, benchmark-harness, benchmark-runs

### FR-2: Tool decision record
- **Description**: A research report scores each candidate per source class on accuracy/completeness, citation
  correctness, freshness, p95 latency, rate limits and operational weight (self-hosted footprint), and records the
  selected primary tool and fallback order per class.
- **Acceptance Criteria**: report contains a decision matrix per class with the scoring method; only self-hosted
  and free public candidates are eligible; a public API is preferred over the best self-hosted candidate of the class
  only if it exceeds it by at least 10 percentage points on accuracy or on citation correctness; rejected tools
  carry a written reason; the report is the input of the gateway construction units.
- **Priority**: Must
- **Related Stories**: benchmark-scoring, tool-decision-report

### FR-3: Research tools in the clodus MCP server and CLI
- **Description**: `clodus` exposes a `research` module with MCP tools and equivalent CLI commands for web search,
  page fetch with content extraction, documentation search, code/repository search and paper search. Tool set and
  names follow the system architecture (`research_<action>`, strict JSON Schema input/output).
- **Acceptance Criteria**: each tool is listed by `tools/list` of `clodus serve --mcp`; each has a CLI equivalent
  with `--json`; results contain for every item: URL, title, snippet, provider id, retrieval timestamp; errors are
  returned as `isError: true` without internal details.
- **Priority**: Must
- **Related Stories**: research-tools-mcp-and-cli, page-fetch-and-fetch-log

### FR-4: Pluggable search providers
- **Description**: Providers implement a common port. Enabling an already implemented provider requires only a
  config entry and, for providers with a free key, a credential in env or OS keychain. Adding a new provider requires one adapter and its
  registration, without changes to tools or routing.
- **Acceptance Criteria**: providers selected by FR-2 are implemented; a keyed provider is inactive until both its
  config entry and credential are present; with no credentials at all every tool returns results from keyless and
  self-hosted providers; page extraction is local in the first release (decision report, 2026-10-11);
  a test adapter registered in tests is routed without changes outside the adapter package.
- **Priority**: Must
- **Related Stories**: provider-port-and-registry, keyless-baseline-providers, self-hosted-extraction-backends

### FR-5: Per-class routing and fallback
- **Description**: For each source class the config defines an ordered provider list. A call goes to the first
  enabled provider; on error, timeout, quota exhaustion or empty result it falls back to the next one.
- **Acceptance Criteria**: the result records the provider that served it and the providers that failed with
  reason; when all providers fail the tool returns an error listing each failure; default order equals the FR-2
  decision.
- **Priority**: Must
- **Related Stories**: class-routing-and-fallback

### FR-6: Rate-limit accounting for free public APIs
- **Description**: Free public APIs publish request limits. Config defines a request rate and an optional daily
  quota per provider; calls are throttled client-side so that the published limits are not exceeded.
- **Acceptance Criteria**: calls above the configured rate wait up to a bounded delay, otherwise the provider is
  skipped as by FR-5 with reason `rate-limit`; a daily quota, when set, is persisted in `.clodus/state.db` and the
  provider is skipped with reason `quota` when exhausted; guard and rate-limit decorators run before every provider
  attempt including the 429 retry; `clodus research usage --json` reports requests per provider for the current
  day and session.
- **Priority**: Should
- **Related Stories**: free-api-rate-limits, provider-usage-report

### FR-7: Outbound query guard
- **Description**: Queries and URLs sent to external providers pass the project secret detector and a source-code
  detector; source code fragments and secrets from the repository are not sent outside.
- **Acceptance Criteria**: a query containing a detected secret is rejected with a reason; a query containing a
  verbatim repository code fragment above a configured length is rejected; in `local-only` mode all external
  providers are disabled; every external call is written to the audit log without query content.
- **Priority**: Must
- **Related Stories**: outbound-secret-guard, outbound-code-fragment-guard, local-only-and-audit

### FR-8: Client-neutral researcher agent definition
- **Description**: The researcher agent has one canonical definition (role, method, tool usage policy, output
  contract) from which client-specific forms are produced: a Claude Code sub-agent in `.claude/agents/` and an
  instruction form for other MCP clients. The agent can be invoked by the developer and by other agents.
- **Acceptance Criteria**: client forms are generated from the canonical source and a check fails if they drift;
  the agent completes the same benchmark question end-to-end in Claude Code and in one other MCP client; Inception
  and Construction agent definitions reference the researcher for external research.
- **Priority**: Must
- **Related Stories**: canonical-agent-definition, client-form-rendering, aidlc-agent-delegation, cross-client-e2e

### FR-9: Internal source research
- **Description**: The agent researches the current repository and `memory-bank/` using the client's file and
  search tools before or alongside external search, and cites internal findings by path and line.
- **Acceptance Criteria**: internal citations have the form `path:line`; for a question answerable from the
  repository the report cites the repository and makes no external call.
- **Priority**: Must
- **Related Stories**: internal-source-research

### FR-10: Research report contract
- **Description**: The agent returns a structured report: question, short answer, findings where each claim carries
  at least one citation (URL or `path:line`, retrieval timestamp, verbatim quote), confidence per finding, open
  gaps and contradictions, tools and providers used with estimated cost. On request the report is saved to
  `memory-bank/research/<slug>.md`.
- **Acceptance Criteria**: report structure is defined by a schema and validated; a report with an uncited claim
  fails validation; the saved file passes the same validation.
- **Priority**: Must
- **Related Stories**: report-schema-and-validation, report-persistence

### FR-11: Citation verification
- **Description**: Before returning a report, every external citation is checked: the URL was fetched during the
  session and the quote is present in the fetched content (normalized whitespace). Failed citations are removed or
  the finding is marked unverified.
- **Acceptance Criteria**: a check (tool or CLI) takes a report and the session fetch log and lists failed
  citations; benchmark reports produced by the agent have 0 failed citations after verification.
- **Priority**: Must
- **Related Stories**: citation-verification

### FR-12: Bilingual documentation
- **Description**: Documentation in `docs/en/` and `docs/ru/`: purpose, architecture, tools and their schemas,
  provider configuration including self-hosted services and adding a provider, usage from Claude Code and other clients, benchmark
  rerun, operational notes. README files updated.
- **Acceptance Criteria**: identical structure in both languages; every MCP tool and config key is documented.
- **Priority**: Must
- **Related Stories**: researcher-docs-bilingual, readme-researcher-section

### FR-13: Installation script with tool selection
- **Description**: An installation script installs `clodus`, lets the developer select self-hosted services
  (SearXNG in the first release, started via `deploy/compose.yaml`) and the free public providers to
  connect, writes the provider configuration, stores optional free keys in the OS keychain or prints the env
  variables to set, and registers the MCP server and the researcher agent in Claude Code and Codex CLI. A non-interactive mode
  takes the same choices from flags or an answers file.
- **Acceptance Criteria**: interactive and non-interactive runs with the same choices produce identical config and
  client registrations; selecting a self-hosted service adds and starts it and routes its class to it; unselected
  providers stay disabled; no credential is written to config files or the repository; a rerun is idempotent and
  can change the selection; `clodus setup --check` reports the state of every selected component.
- **Priority**: Must
- **Related Stories**: install-script-bootstrap, self-hosted-services-selection, free-provider-selection, client-registration, non-interactive-setup

### FR-14: Minimal clodus skeleton
- **Description**: The Go module and `clodus` binary skeleton required by the `research` module: cobra CLI, fx
  composition, MCP stdio server with a tool registry, config loading, credential resolution (env, OS keychain),
  audit log and `.clodus/state.db`, following the system-architecture and tech-stack standards.
- **Acceptance Criteria**: `clodus version` and `clodus serve --mcp` run; a module registers a tool and a CLI
  command without changes to the entry points; credentials resolve from env first, then keychain; lint and tests
  pass under the coding standards.
- **Priority**: Must
- **Related Stories**: go-module-scaffold, mcp-stdio-server, config-and-credentials, audit-log-and-state

---

## Non-Functional Requirements

### Performance
| Requirement | Metric | Target |
|-------------|--------|--------|
| Search tool call | p95 latency per provider attempt | < 10 s, configurable timeout |
| Page fetch | p95 latency | < 15 s, configurable timeout |
| Token consumption | Context tokens | Not constrained |

### Reliability
| Requirement | Metric | Target |
|-------------|--------|--------|
| Provider failure | Calls served when at least one provider of the class is up | 100 % via fallback |
| Rate limits | Behavior on HTTP 429 | Retry with backoff once, then fallback |

### Security
| Requirement | Standard | Notes |
|-------------|----------|-------|
| Credentials | env / OS keychain | Per tech-stack standard; never in config or repository |
| Outbound data | Secret redaction, provider allow-list, `local-only` | Per system-architecture standard; FR-7 |
| Fetched content | Treated as untrusted data | Instructions inside fetched pages are not executed by the agent |

### Portability
| Requirement | Metric | Target |
|-------------|--------|--------|
| MCP clients | Clients verified end-to-end | Claude Code + Codex CLI |
| Transport | MCP transport | stdio; Streamable HTTP per architecture standard |

---

## Constraints

### Technical Constraints

**Project-wide standards**: Required standards will be loaded from memory-bank standards folder by Construction Agent

**Intent-specific constraints**:
- No Go module exists yet; this intent creates the minimal `clodus` skeleton (module, cobra CLI, fx composition,
  MCP stdio server) needed by the `research` module.
- Built-in `WebSearch`/`WebFetch` are Claude Code specific: benchmarked as a reference, not used as the portable
  baseline.
- Benchmark runs use only self-hosted services (started locally with docker compose) and free public APIs.
- Firecrawl self-hosted (AGPL-3.0) was benchmarked only as a separate service; it is not part of the first release.

### Business Constraints
- No paid services, trials or paid tiers (scope change 2026-10-10).

### Execution Constraints
- Independent work (benchmark runs per source class, bolts without mutual dependencies, parallel units) is executed
  in parallel through Orca orchestration (`orchestration` skill): supervised workers, one git worktree per work
  branch, task DAG derived from bolt dependencies.
- Production code and tests are written by workers running the Sonnet model (`claude-sonnet-5-5`); planning,
  review, triage and merge decisions stay with the coordinating session.

---

## Assumptions

| Assumption | Risk if Invalid | Mitigation |
|------------|-----------------|------------|
| Free sources cover every class (SearXNG for web, DeepWiki/Context7 free tier for docs, GitHub API for code, arXiv/OpenAlex/Crossref for papers) | A class has weak coverage | Record the gap in FR-2 and in docs; no paid fallback |
| Docker is available to run self-hosted services | Self-hosted candidates cannot run | Installer and benchmark report the missing prerequisite |
| LLM-judged accuracy agrees with reference answers | Scores biased | Human spot-check of at least 20 % of judgements; record agreement rate |
| Other MCP clients support stdio servers and sub-agent-like instructions | Portability claim fails | Instruction form without sub-agent features; document limitations |

---

## Open Questions

| Question | Owner | Due Date | Resolution |
|----------|-------|----------|------------|
| Which second MCP client is used for the portability check | Developer | Checkpoint 2 | Resolved: Codex CLI |
| Is SearXNG added as the self-hosted web baseline | Developer | Checkpoint 2 | Resolved: optional, selected in the installation script (FR-13) |
| Tools via a `clodus` gateway or third-party MCP servers configured directly | Developer | Checkpoint 2 | Resolved: `clodus` gateway (recommended option; required by FR-5, FR-6, FR-7); confirm at Checkpoint 3 |
