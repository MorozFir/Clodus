---
id: research-gateway-routing
unit: research-gateway
intent: researcher-agent
type: tdd-verified-construction-bolt
status: planned
stories:
  - provider-port-and-registry
  - class-routing-and-fallback
  - research-tools-mcp-and-cli
  - page-fetch-and-fetch-log
created: 2026-10-09T12:40:00Z
started: null
completed: null
current_stage: null
stages_completed: []
requires_bolts:
  - clodus-skeleton-foundation
enables_bolts:
  - research-gateway-guard
  - research-gateway-rate-limits
  - research-gateway-keyless-providers
  - research-gateway-self-hosted-backends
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
verification:
  profile: go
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
- research-gateway-rate-limits
- research-gateway-keyless-providers
- research-gateway-self-hosted-backends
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
