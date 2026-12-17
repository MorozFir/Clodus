---
id: research-gateway-observer-wiring
unit: research-gateway
intent: researcher-agent
type: tdd-verified-construction-bolt
status: complete
stories:
  - free-api-rate-limits
  - provider-usage-report
  - outbound-secret-guard
created: 2026-10-16T03:00:00.000Z
started: 2026-10-16T12:20:00.000Z
completed: "2026-10-16T12:33:39Z"
current_stage: null
stages_completed: []
requires_bolts:
  - research-gateway-guard
  - research-gateway-rate-limits
enables_bolts:
  - researcher-agent-integration
requires_units:
  - clodus-skeleton
blocks: false
complexity:
  avg_complexity: 2
  avg_uncertainty: 2
  max_dependencies: 2
  testing_scope: 2
executor: sonnet
work_branch: feature/researcher-agent--construction--research-gateway-observer-wiring--researcher-agent
owned_paths:
  - internal/research/router/**
  - internal/research/ratelimit/**
  - internal/research/guard/observer.go
  - internal/research/module.go
  - internal/research/tools/**
verification:
  profile: go
  stub_files:
    - internal/research/tools/session.go
    - internal/research/ratelimit/observer.go
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

# Bolt: research-gateway-observer-wiring

## Overview

Integration wiring deferred from research-gateway-rate-limits after research-gateway-guard and research-gateway-rate-limits
were developed in parallel.

## Scope (deferred findings of research-gateway-rate-limits)

- f-9233d338352d: the router does not pass the failure reason of a provider attempt (Rejection.FailureReason) to the
  observers; guard and limiter rejections are not recorded through the router observer hook (Limiter.Observe,
  router.AsObserver).
- f-5f5f4f7a18ca, f-90e76d4c61ae: the usage report session id differs from the server session id used by the fetch log, so
  "requests this session" is always 0 for the CLI and `--session` needs an id that nothing prints.

Details: `memory-bank/bolts/research-gateway-rate-limits/review-findings.md`.

## Acceptance

- Each finding has a failing repro test before the fix and passes after it.
- No regression of the guard and rate-limit acceptance tests.
