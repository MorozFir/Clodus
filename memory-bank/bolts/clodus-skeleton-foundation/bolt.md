---
id: clodus-skeleton-foundation
unit: clodus-skeleton
intent: researcher-agent
type: tdd-verified-construction-bolt
status: complete
stories:
  - go-module-scaffold
  - mcp-stdio-server
  - config-and-credentials
  - audit-log-and-state
created: 2026-10-09T12:40:00.000Z
started: 2026-10-09T12:31:20.000Z
completed: "2026-10-09T20:52:24Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-09T13:25:15.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-10-09T13:25:15.000Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-10-09T15:04:23.000Z
    artifact: vc-03-implementation-notes.md
  - name: verify
    completed: 2026-10-09T20:42:13.000Z
    artifact: review-findings.md
  - name: report
    completed: 2026-10-09T20:52:24.000Z
    artifact: vc-04-verification-report.md
requires_bolts:
  - clodus-skeleton-vendor-relocation
enables_bolts:
  - research-gateway-routing
requires_units: []
blocks: false
complexity:
  avg_complexity: 2
  avg_uncertainty: 1
  max_dependencies: 1
  testing_scope: 2
executor: sonnet
work_branch: feature/researcher-agent--construction--clodus-skeleton-foundation--researcher-agent
owned_paths:
  - go.mod
  - go.sum
  - go.work
  - go.work.sum
  - cmd/clodus/**
  - internal/app/**
  - internal/cli/**
  - internal/mcp/**
  - internal/config/**
  - internal/secrets/**
  - internal/audit/**
  - internal/state/**
  - .golangci.yml
  - Makefile
  - .gitignore
verification:
  profile: go
  stub_files:
    - cmd/clodus/main.go
    - internal/app/app.go
    - internal/cli/cli.go
    - internal/cli/errors.go
    - internal/cli/version.go
    - internal/cli/config_cmd.go
    - internal/cli/serve.go
    - internal/mcp/registry.go
    - internal/mcp/server.go
    - internal/config/config.go
    - internal/secrets/secrets.go
    - internal/audit/audit.go
    - internal/state/state.go
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

# Bolt: clodus-skeleton-foundation

## Overview

Go module, clodus binary, MCP stdio server, config, credentials, audit log and state store.

## Objective

Deliver the stories below; touch only the owned paths listed in the frontmatter. Executor profile: `sonnet` (code and tests written by Sonnet workers; plan, review, triage and merge in the coordinating session).

## Stories Included

- **go-module-scaffold**: a Go module with the `clodus` binary, cobra root command, fx composition and enforced lint/test tooling (Must)
- **mcp-stdio-server**: `clodus serve --mcp` to expose every registered tool over stdio with strict JSON Schemas (Must)
- **config-and-credentials**: typed configuration from `.clodus/config.yaml` and credentials resolved from env or OS keychain (Must)
- **audit-log-and-state**: an append-only JSON-lines audit log and a migrated `.clodus/state.db` (Must)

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
- None

### Enables
- research-gateway-routing

## Work Branch

`feature/researcher-agent--construction--clodus-skeleton-foundation--researcher-agent` (worktree created from `feature/researcher-agent`, CLAUDE.md §3).

## Success Criteria

- [ ] All stories implemented
- [ ] All acceptance criteria and edge cases of the stories covered
- [ ] Tests passing
- [ ] Only owned paths changed

## Notes

- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
