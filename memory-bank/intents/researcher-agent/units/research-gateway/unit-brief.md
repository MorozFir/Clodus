---
unit: research-gateway
intent: researcher-agent
phase: inception
status: stories-defined
unit_type: backend
default_bolt_type: tdd-verified-construction-bolt
created: 2026-10-09T12:40:00Z
updated: 2026-10-09T12:40:00Z
---

# Unit Brief: research-gateway

## Purpose

Implement the `research` module of `clodus`: provider port, routing with fallback, MCP tools and CLI, page fetch with fetch log, outbound guard, cost and budgets, and the provider adapters selected by the decision report.

## Scope

### In Scope
- Search provider port and registry
- Per-class routing and fallback
- Research MCP tools and CLI commands
- Page fetch with extraction and fetch log
- Outbound secret guard
- Outbound code fragment guard
- local-only mode and external call audit
- Provider cost estimate
- Budget limits and spend report
- Keyless baseline providers
- Paid provider adapters

### Out of Scope
- Report validation (research-report)
- Caching of results
- RAG and memory integration

---

## Assigned Requirements

| FR | Requirement | Priority |
|----|-------------|----------|
| FR-3 | Research tools in the clodus MCP server and CLI | Must |
| FR-4 | Pluggable search providers | Must |
| FR-5 | Per-class routing and fallback | Must |
| FR-6 | Cost accounting and budget limits | Should |
| FR-7 | Outbound query guard | Must |

---

## Story Summary

| Metric | Count |
|--------|-------|
| Total Stories | 11 |
| Must Have | 9 |
| Should Have | 2 |
| Could Have | 0 |

### Stories

| Story ID | Title | Priority | Status |
|----------|-------|----------|--------|
| provider-port-and-registry | Search provider port and registry | Must | Planned |
| class-routing-and-fallback | Per-class routing and fallback | Must | Planned |
| research-tools-mcp-and-cli | Research MCP tools and CLI commands | Must | Planned |
| page-fetch-and-fetch-log | Page fetch with extraction and fetch log | Must | Planned |
| outbound-secret-guard | Outbound secret guard | Must | Planned |
| outbound-code-fragment-guard | Outbound code fragment guard | Must | Planned |
| local-only-and-audit | local-only mode and external call audit | Must | Planned |
| provider-cost-estimate | Provider cost estimate | Should | Planned |
| budget-limits-and-spend-report | Budget limits and spend report | Should | Planned |
| keyless-baseline-providers | Keyless baseline providers | Must | Planned |
| paid-provider-adapters | Paid provider adapters | Must | Planned |

---

## Dependencies

### Depends On
- clodus-skeleton
- search-benchmark

### Depended By
- research-installer
- research-report
- researcher-agent

---

## Technical Context

Go module `internal/research` behind ports; adapters per provider; contract tests with recorded fixtures.

---

## Constraints

- Bilingual comments, no agent wording in code, comments or commits (CLAUDE.md §1, §5).
- Each bolt changes only its `owned_paths`.
- Code and tests written by Sonnet workers (`executor: sonnet`) under Orca orchestration.

---

## Success Criteria

- [ ] All acceptance criteria of the stories met
- [ ] Gates and verification loop of the bolt type passed
- [ ] Assigned requirements traced to stories

---

## Bolt Suggestions

| Bolt | Type | Stories |
|------|------|---------|
| research-gateway-routing | tdd-verified-construction-bolt | provider-port-and-registry, class-routing-and-fallback, research-tools-mcp-and-cli, page-fetch-and-fetch-log |
| research-gateway-guard | tdd-verified-construction-bolt | outbound-secret-guard, outbound-code-fragment-guard, local-only-and-audit |
| research-gateway-budget | tdd-verified-construction-bolt | provider-cost-estimate, budget-limits-and-spend-report |
| research-gateway-keyless-providers | tdd-verified-construction-bolt | keyless-baseline-providers |
| research-gateway-paid-providers | tdd-verified-construction-bolt | paid-provider-adapters |
