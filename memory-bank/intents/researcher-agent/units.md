---
intent: researcher-agent
phase: inception
status: units-decomposed
updated: 2026-10-10T13:00:00Z
---

# researcher-agent - Unit Decomposition

## Units Overview

This intent decomposes into 7 units. File ownership per bolt is fixed in each bolt's `owned_paths` so that bolts
without a dependency path between them run in parallel worktrees under Orca orchestration. Code and tests are
written by Sonnet workers (`executor: sonnet`).

### Unit 1: clodus-skeleton

**Description**: Go module and `clodus` binary skeleton: cobra CLI, fx composition, MCP stdio server with a tool
registry, config loading, credential resolution, audit log and SQLite state.

**Assigned Requirements**: FR-14

**Stories**: relocate-specsmd-vendor-dir, go-module-scaffold, mcp-stdio-server, config-and-credentials, audit-log-and-state

**Deliverables**: `go.mod`, `go.sum`, `cmd/clodus/**`, `internal/{app,cli,mcp,config,secrets,audit,state}/**`,
`.golangci.yml`, `Makefile`

**Dependencies**: Depends on: none. Depended by: research-gateway, researcher-agent, research-installer.

**Estimated Complexity**: M

### Unit 2: search-benchmark

**Description**: Spike: question set with reference answers, standalone harness that runs candidate tools, scoring
with an LLM judge and human spot-check, benchmark runs and the tool decision report.

**Assigned Requirements**: FR-1, FR-2

**Stories**: benchmark-question-set, benchmark-harness, benchmark-scoring, free-candidate-set, benchmark-runs,
tool-decision-report

**Deliverables**: `bench/search/**` (separate Go module), `memory-bank/intents/researcher-agent/research/**`

**Dependencies**: Depends on: none. Depended by: research-gateway (provider bolts).

**Estimated Complexity**: L

### Unit 3: research-gateway

**Description**: `internal/research` module: provider port and registry, per-class routing with fallback, MCP
tools and CLI commands, page fetch with fetch log, outbound guard, rate limits for free public APIs, self-hosted
extraction backends, free provider adapters
selected by the decision report.

**Assigned Requirements**: FR-3, FR-4, FR-5, FR-6, FR-7

**Stories**: provider-port-and-registry, class-routing-and-fallback, research-tools-mcp-and-cli,
page-fetch-and-fetch-log, outbound-secret-guard, outbound-code-fragment-guard, local-only-and-audit,
free-api-rate-limits, provider-usage-report, keyless-baseline-providers, self-hosted-extraction-backends

**Deliverables**: `internal/research/**`

**Dependencies**: Depends on: clodus-skeleton, search-benchmark (provider bolts). Depended by: research-report,
research-installer, researcher-agent.

**Estimated Complexity**: L

### Unit 4: research-report

**Description**: Research report contract: JSON Schema and Markdown rendering, validator, citation verification
against the fetch log, persistence to `memory-bank/research/`.

**Assigned Requirements**: FR-10, FR-11

**Stories**: report-schema-and-validation, citation-verification, report-persistence

**Deliverables**: `internal/research/report/**`, `internal/research/schema/report.schema.json`

**Dependencies**: Depends on: research-gateway (fetch log). Depended by: researcher-agent.

**Estimated Complexity**: M

### Unit 5: researcher-agent

**Description**: Canonical client-neutral researcher definition, rendering into Claude Code and Codex CLI forms with
a drift check, internal-first research policy, delegation from AI-DLC agents through a recorded upstream patch, and
the cross-client end-to-end check.

**Assigned Requirements**: FR-8, FR-9

**Stories**: canonical-agent-definition, internal-source-research, client-form-rendering, aidlc-agent-delegation,
cross-client-e2e

**Deliverables**: `agents/researcher/**`, `internal/agentdef/**`, `.claude/agents/researcher.md`,
`.codex/**` researcher form, `third_party/specsmd/patches/researcher-delegation.patch` and materialized files

**Dependencies**: Depends on: clodus-skeleton, research-report, research-gateway, research-installer (e2e bolt).
Depended by: researcher-docs.

**Estimated Complexity**: M

### Unit 6: research-installer

**Description**: Installation script and `clodus setup`: binary installation, selection of self-hosted services
(SearXNG, Crawl4AI, Firecrawl), free public provider selection, credential storage, client registration for Claude
Code and Codex CLI, non-interactive mode and `--check`.

**Assigned Requirements**: FR-13

**Stories**: install-script-bootstrap, self-hosted-services-selection, free-provider-selection, client-registration,
non-interactive-setup

**Deliverables**: `scripts/install.sh`, `internal/setup/**`, `deploy/compose.yaml`, `deploy/searxng/**`

**Dependencies**: Depends on: clodus-skeleton, research-gateway (routing config), researcher-agent (definition
bolt). Depended by: researcher-agent (e2e bolt), researcher-docs.

**Estimated Complexity**: M

### Unit 7: researcher-docs

**Description**: Bilingual documentation and README updates for the researcher agent, the `research` module,
installation and the benchmark.

**Assigned Requirements**: FR-12

**Stories**: researcher-docs-bilingual, readme-researcher-section

**Deliverables**: `docs/en/research/**`, `docs/ru/research/**`, `README.md`, `README.ru.md`

**Dependencies**: Depends on: all other units. Depended by: none.

**Estimated Complexity**: S

## Requirement-to-Unit Mapping

- **FR-1** benchmark → `search-benchmark`
- **FR-2** decision record → `search-benchmark`
- **FR-3** MCP tools and CLI → `research-gateway`
- **FR-4** pluggable providers → `research-gateway`
- **FR-5** routing and fallback → `research-gateway`
- **FR-6** rate limits for free APIs → `research-gateway`
- **FR-7** outbound guard → `research-gateway`
- **FR-8** agent definition → `researcher-agent`
- **FR-9** internal sources → `researcher-agent`
- **FR-10** report contract → `research-report`
- **FR-11** citation verification → `research-report`
- **FR-12** documentation → `researcher-docs`
- **FR-13** installation script → `research-installer`
- **FR-14** clodus skeleton → `clodus-skeleton`

## Unit Dependency Graph

```text
clodus-skeleton ──► research-gateway ──► research-report ──► researcher-agent(definition)
                         ▲      │                                   │
search-benchmark ────────┘      └──────► research-installer ◄───────┘
                                                 │
                                                 ▼
                                   researcher-agent(e2e) ──► researcher-docs
```

## Scope Change 2026-10-10T13:00:00Z

Free search only, self-hosted first: bolts `research-gateway-budget` and `research-gateway-paid-providers` removed;
`research-gateway-rate-limits` and `research-gateway-self-hosted-backends` added; installer stories replaced by
`self-hosted-services-selection` and `free-provider-selection`; `free-candidate-set` added to the benchmark.
