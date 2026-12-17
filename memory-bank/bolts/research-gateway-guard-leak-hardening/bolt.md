---
id: research-gateway-guard-leak-hardening
unit: research-gateway
intent: researcher-agent
type: tdd-verified-construction-bolt
status: complete
stories:
  - outbound-secret-guard
  - outbound-code-fragment-guard
created: 2026-10-16T01:10:00.000Z
started: 2026-10-16T00:57:00.000Z
completed: "2026-10-16T01:08:31Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-16T00:58:34.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-10-16T01:02:13.000Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-10-16T01:05:00.000Z
    artifact: vc-03-implementation-notes.md
  - name: verify
    completed: 2026-10-16T01:15:00.000Z
    artifact: review-findings.md
requires_bolts:
  - research-gateway-guard
enables_bolts:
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
work_branch: feature/researcher-agent--construction--research-gateway-guard-leak-hardening--researcher-agent
owned_paths:
  - internal/research/guard/**
  - internal/research/tools/fetchguard.go
verification:
  profile: go
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

# Bolt: research-gateway-guard-leak-hardening

## Overview

Follow-up of research-gateway-guard. Closes three outbound leak paths deferred from its review because the gate does not
allow advisory findings in an extra fix round.

## Scope (deferred findings of research-gateway-guard)

- f-01d987c69ba6: the code-fragment scan skips the Library field sent to documentation providers.
- f-085a516ecda6: a bearer token inside a form- or percent-encoded URL in search query text is not detected.
- f-091c57d0a956: a repository file name included in a fragment rejection reason reaches stderr without neutralisation.

Details, triggers and verdicts: `memory-bank/bolts/research-gateway-guard/review-findings.md`.

## Acceptance

- Each finding has a failing repro test before the fix and passes after it.
- No regression of the research-gateway-guard acceptance tests.
