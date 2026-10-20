---
id: research-gateway-fetch-charset
unit: research-gateway
intent: researcher-agent
type: tdd-verified-construction-bolt
status: complete
stories:
  - fetch-charset-and-truncation
created: 2026-10-10T14:31:23.000Z
started: 2026-10-10T19:40:00.000Z
completed: "2026-10-11T15:01:54Z"
current_stage: null
stages_completed: []
requires_bolts:
  - research-gateway-routing
enables_bolts:
  - research-gateway-self-hosted-backends
requires_units:
  - clodus-skeleton
blocks: false
complexity:
  avg_complexity: 2
  avg_uncertainty: 1
  max_dependencies: 1
  testing_scope: 2
executor: sonnet
work_branch: feature/researcher-agent--construction--research-gateway-fetch-charset--researcher-agent
owned_paths:
  - internal/research/fetch/*.go
  - internal/research/fetch/testdata/**
  - internal/research/tools/service.go
  - internal/research/tools/fetch_truncated_log_test.go
verification:
  profile: go
  stub_files:
    - internal/research/fetch/log.go
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

# Bolt: research-gateway-fetch-charset

## Overview

Follow-up of research-gateway-routing, whose verify loop reached its round limit with open findings on page text
decoding and the truncation flag (decision of 2026-10-10: complete routing, fix in a dedicated bolt).

## Objective

Deliver the story below; touch only the owned paths. Executor profile: `sonnet`.

## Stories Included

- **fetch-charset-and-truncation**: correct charset decoding and an honest truncation flag (Must)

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
- research-gateway-self-hosted-backends

## Work Branch

`feature/researcher-agent--construction--research-gateway-fetch-charset--researcher-agent` (worktree created from `feature/researcher-agent`, CLAUDE.md §3).

## Success Criteria

- [ ] All stories implemented
- [ ] All acceptance criteria and edge cases of the stories covered
- [ ] Tests passing
- [ ] Only owned paths changed

## Notes

- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
