---
id: research-gateway-paid-providers
unit: research-gateway
intent: researcher-agent
type: tdd-verified-construction-bolt
status: planned
stories:
  - paid-provider-adapters
created: 2026-10-09T12:40:00Z
started: null
completed: null
current_stage: null
stages_completed: []
requires_bolts:
  - research-gateway-routing
  - search-benchmark-decision
  - research-gateway-budget
enables_bolts:
  - research-installer-setup
requires_units:
  - clodus-skeleton
  - search-benchmark
blocks: false
complexity:
  avg_complexity: 2
  avg_uncertainty: 2
  max_dependencies: 3
  testing_scope: 2
executor: sonnet
work_branch: feature/researcher-agent--construction--research-gateway-paid-providers--researcher-agent
owned_paths:
  - internal/research/providers/paid/**
verification:
  profile: go
---

# Bolt: research-gateway-paid-providers

## Overview

Paid provider adapters that passed the decision threshold.

## Objective

Deliver the stories below; touch only the owned paths listed in the frontmatter. Executor profile: `sonnet` (code and tests written by Sonnet workers; plan, review, triage and merge in the coordinating session).

## Stories Included

- **paid-provider-adapters**: adapters for the paid providers that passed the decision threshold (Must)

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
- research-gateway-routing
- search-benchmark-decision
- research-gateway-budget

### Enables
- research-installer-setup

## Work Branch

`feature/researcher-agent--construction--research-gateway-paid-providers--researcher-agent` (worktree created from `feature/researcher-agent`, CLAUDE.md §3).

## Success Criteria

- [ ] All stories implemented
- [ ] All acceptance criteria and edge cases of the stories covered
- [ ] Tests passing
- [ ] Only owned paths changed

## Notes

- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
