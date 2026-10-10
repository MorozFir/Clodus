---
id: research-gateway-routing
unit: research-gateway
intent: researcher-agent
type: tdd-verified-construction-bolt
status: in-progress
stories:
  - provider-port-and-registry
  - class-routing-and-fallback
  - research-tools-mcp-and-cli
  - page-fetch-and-fetch-log
created: 2026-10-09T12:40:00Z
started: 2026-10-09T21:10:00Z
completed: null
current_stage: verify
stages_completed:
  - name: plan
    completed: 2026-10-10T07:05:00Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-10-10T08:00:00Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-10-10T20:30:00Z
    artifact: vc-03-implementation-notes.md
requires_bolts:
  - clodus-skeleton-foundation
enables_bolts:
  - research-gateway-guard
  - research-gateway-budget
  - research-gateway-keyless-providers
  - research-gateway-paid-providers
  - research-report-contract
requires_units:
  - clodus-skeleton
blocks: false
complexity:
  avg_complexity: 3
  avg_uncertainty: 2
  max_dependencies: 2
  testing_scope: 2
executor: sonnet
work_branch: feature/researcher-agent--construction--research-gateway-routing--researcher-agent
owned_paths:
  - internal/research/module.go
  - internal/research/provider/**
  - internal/research/router/**
  - internal/research/tools/**
  - internal/research/fetch/**
  - internal/research/config/**
  - internal/research/testutil/**
  # EN: Extension approved at the planning checkpoint (ask 2026-10-09): mcp.ToolError so a tool can return isError with a
  # EN: provider list (class-routing-and-fallback#AC-3); carried-over findings f-c71c12af1fe6, f-d57d919614d0 live in server.go.
  # RU: Расширение одобрено на контрольной точке планирования: mcp.ToolError, чтобы инструмент возвращал isError со списком
  # RU: провайдеров (class-routing-and-fallback#AC-3); перенесенные замечания f-c71c12af1fe6, f-d57d919614d0 находятся в server.go.
  - internal/mcp/**
  # EN: One line registering research.Module in app.Module (research tools must be listed by `serve --mcp`).
  # RU: Одна строка регистрации research.Module в app.Module (инструменты research должны выдаваться `serve --mcp`).
  - internal/app/app.go
  # EN: Dependencies go-shiori/go-readability (MIT) and golang.org/x/net (BSD-3) for main-content extraction.
  # RU: Зависимости go-shiori/go-readability (MIT) и golang.org/x/net (BSD-3) для извлечения основного содержимого.
  - go.mod
  - go.sum
verification:
  profile: go
  stub_files:
    - go.mod
    - go.sum
    - internal/research/module.go
    - internal/research/config/config.go
    - internal/research/provider/provider.go
    - internal/research/provider/errors.go
    - internal/research/provider/registry.go
    - internal/research/router/router.go
    - internal/research/router/decorator.go
    - internal/research/fetch/fetch.go
    - internal/research/fetch/policy.go
    - internal/research/fetch/extract.go
    - internal/research/fetch/log.go
    - internal/research/tools/service.go
    - internal/research/tools/tools.go
    - internal/research/tools/commands.go
    - internal/mcp/tool_error.go
---

# Bolt: research-gateway-routing

## Overview

Provider port, registry, class routing with fallback, research MCP tools and CLI, page fetch with fetch log.

## Objective

Deliver the stories below; touch only the owned paths listed in the frontmatter. Executor profile: `sonnet` (code and tests written by Sonnet workers; plan, review, triage and merge in the coordinating session).

## Stories Included

- **provider-port-and-registry**: a provider port with capabilities per source class and an fx registry (Must)
- **class-routing-and-fallback**: calls routed to the first enabled provider of the class and fallen back on failure (Must)
- **research-tools-mcp-and-cli**: MCP tools and CLI commands for web, docs, code and paper search and page fetch (Must)
- **page-fetch-and-fetch-log**: pages fetched as clean text and every fetch recorded per session (Must)

## Bolt Type

**Type**: tdd-verified-construction-bolt
**Definition**: `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md`

## Stages

- [ ] **1. plan (CP-A) → vc-01-plan.md**
- [ ] **2. test (CP-B) → tests, vc-02-test-plan.md, test lock**
- [ ] **3. implement → source, vc-03-implementation-notes.md**
- [ ] **4. verify → verification rounds, review-findings.md**
- [ ] **5. report (CP-C) → vc-04-verification-report.md**

## Dependencies

### Requires
- clodus-skeleton-foundation

### Enables
- research-gateway-guard
- research-gateway-budget
- research-gateway-keyless-providers
- research-gateway-paid-providers
- research-report-contract

## Work Branch

`feature/researcher-agent--construction--research-gateway-routing--researcher-agent` (worktree created from `feature/researcher-agent`, CLAUDE.md §3).

## Success Criteria

- [ ] All stories implemented
- [ ] All acceptance criteria and edge cases of the stories covered
- [ ] Tests passing
- [ ] Only owned paths changed

## Notes

- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
