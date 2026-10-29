---
id: research-gateway-rate-limits
unit: research-gateway
intent: researcher-agent
type: tdd-verified-construction-bolt
status: complete
stories:
  - free-api-rate-limits
  - provider-usage-report
created: 2026-10-10T13:00:00.000Z
started: 2026-10-10T19:50:00.000Z
completed: "2026-10-16T01:22:24Z"
current_stage: null
stages_completed: []
requires_bolts:
  - research-gateway-routing
enables_bolts:
  - research-installer-setup
  - researcher-agent-integration
requires_units:
  - clodus-skeleton
blocks: false
complexity:
  avg_complexity: 2
  avg_uncertainty: 1
  max_dependencies: 1
  testing_scope: 2
executor: sonnet
work_branch: feature/researcher-agent--construction--research-gateway-rate-limits--researcher-agent
owned_paths:
  - internal/research/ratelimit/**
  - internal/research/config/config.go
  - internal/research/tools/commands.go
  - internal/research/tools/subcommands.go
  - internal/research/module.go
verification:
  profile: go
  stub_files:
    - internal/research/ratelimit/limits.go
    - internal/research/ratelimit/defaults.go
    - internal/research/ratelimit/limiter.go
    - internal/research/ratelimit/tracker.go
    - internal/research/ratelimit/usage.go
    - internal/research/ratelimit/command.go
    - internal/research/ratelimit/module.go
    - internal/research/config/config.go
    - internal/research/tools/subcommands.go
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

# Bolt: research-gateway-rate-limits

## Overview

Client-side rate limits and daily quotas for free public APIs, and the provider usage report.

## Objective

Deliver the stories below; touch only the owned paths listed in the frontmatter. Executor profile: `sonnet` (code and tests written by Sonnet workers; plan, review, triage and merge in the coordinating session).

## Stories Included

- **free-api-rate-limits**
- **provider-usage-report**

## Bolt Type

**Type**: tdd-verified-construction-bolt
**Definition**: `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md`

## Stages

- [ ] **1. plan (CP-A)** → vc-01-plan.md
- [ ] **2. test (CP-B)** → tests, vc-02-test-plan.md, test lock
- [ ] **3. implement** → source, vc-03-implementation-notes.md
- [ ] **4. verify** → verification rounds, review-findings.md
- [ ] **5. report (CP-C)** → vc-04-verification-report.md

## Dependencies

### Requires
- research-gateway-routing

### Enables
- research-installer-setup
- researcher-agent-integration

## Work Branch

`feature/researcher-agent--construction--research-gateway-rate-limits--researcher-agent` (worktree created from `feature/researcher-agent`, CLAUDE.md §3).

## Success Criteria

- [ ] All stories implemented
- [ ] All acceptance criteria and edge cases of the stories covered
- [ ] Tests passing
- [ ] Only owned paths changed

## Notes

- Created by the scope change of 2026-10-10 (free search only, self-hosted first).
- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
