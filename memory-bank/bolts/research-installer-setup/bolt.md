---
id: research-installer-setup
unit: research-installer
intent: researcher-agent
type: tdd-verified-construction-bolt
status: in-progress
stories:
  - install-script-bootstrap
  - self-hosted-services-selection
  - free-provider-selection
  - client-registration
  - non-interactive-setup
created: 2026-10-09T12:40:00Z
started: 2026-10-16T12:00:00.000Z
completed: null
current_stage: plan
stages_completed: []
requires_bolts:
  - researcher-agent-definition
  - research-gateway-keyless-providers
  - research-gateway-self-hosted-backends
  - research-gateway-rate-limits
enables_bolts:
  - researcher-agent-integration
requires_units:
  - clodus-skeleton
  - research-report
  - search-benchmark
blocks: false
complexity:
  avg_complexity: 3
  avg_uncertainty: 2
  max_dependencies: 3
  testing_scope: 3
executor: sonnet
work_branch: feature/researcher-agent--construction--research-installer-setup--researcher-agent
owned_paths:
  - scripts/install.sh
  - internal/setup/**
  - deploy/compose.yaml
  - deploy/searxng/**
  # EN: Extensions approved at CP-A (2026-10-16): SearXNG settings and backends wiring, strict SearXNG probe, setup command registration, x/term for hidden key entry.
  # RU: Расширения, одобренные на CP-A (2026-10-16): настройки SearXNG и подключение бэкендов, строгая проверка SearXNG, регистрация команды setup, x/term для скрытого ввода ключа.
  - internal/research/config/config.go
  - internal/research/module.go
  - internal/research/fetch/backends/searxng.go
  - internal/app/app.go
  - go.mod
  - go.sum
verification:
  profile: go
  loop: { max_rounds: 4, max_extra_rounds: 2 }
  production_globs:
    - internal/setup/**/*.go
    - internal/research/config/config.go
    - internal/research/module.go
    - internal/research/fetch/backends/searxng.go
    - internal/app/app.go
  stub_files:
    - internal/setup/answers.go
    - internal/setup/catalog.go
    - internal/setup/env.go
    - internal/setup/prompt.go
    - internal/setup/configfile.go
    - internal/setup/services.go
    - internal/setup/credentials.go
    - internal/setup/clients.go
    - internal/setup/codextoml.go
    - internal/setup/apply.go
    - internal/setup/check.go
    - internal/setup/command.go
    - internal/setup/module.go
    - internal/research/config/config.go
    - internal/research/module.go
    - internal/research/fetch/backends/searxng.go
    - internal/app/app.go
---

# Bolt: research-installer-setup

## Overview

Install script and clodus setup: SearXNG option, provider selection, credentials, client registration, non-interactive mode.

## Objective

Deliver the stories below; touch only the owned paths listed in the frontmatter. Executor profile: `sonnet` (code and tests written by Sonnet workers; plan, review, triage and merge in the coordinating session).

## Stories Included

- **install-script-bootstrap**: `scripts/install.sh` that installs the `clodus` binary and starts `clodus setup` (Must)
- **self-hosted-services-selection**: choose and start self-hosted SearXNG (Must)
- **free-provider-selection**: choose free public APIs and optional free keys (Must)
- **client-registration**: clodus and the researcher registered in Claude Code and Codex CLI (Must)
- **non-interactive-setup**: setup driven by flags or an answers file, rerunnable, with `--check` (Must)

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
- researcher-agent-definition
- research-gateway-keyless-providers
- research-gateway-self-hosted-backends
- research-gateway-rate-limits

### Enables
- researcher-agent-integration

## Work Branch

`feature/researcher-agent--construction--research-installer-setup--researcher-agent` (worktree created from `feature/researcher-agent`, CLAUDE.md §3).

## Success Criteria

- [ ] All stories implemented
- [ ] All acceptance criteria and edge cases of the stories covered
- [ ] Tests passing
- [ ] Only owned paths changed

## Notes

- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
