---
id: research-gateway-guard
unit: research-gateway
intent: researcher-agent
type: tdd-verified-construction-bolt
status: planned
stories:
  - outbound-secret-guard
  - outbound-code-fragment-guard
  - local-only-and-audit
created: 2026-10-09T12:40:00Z
started: null
completed: null
current_stage: null
stages_completed: []
requires_bolts:
  - research-gateway-routing
enables_bolts:
  - researcher-agent-integration
requires_units:
  - clodus-skeleton
blocks: false
complexity:
  avg_complexity: 3
  avg_uncertainty: 2
  max_dependencies: 1
  testing_scope: 2
executor: sonnet
work_branch: feature/researcher-agent--construction--research-gateway-guard--researcher-agent
owned_paths:
  - internal/research/guard/**
verification:
  profile: go
---

# Bolt: research-gateway-guard

## Overview

Outbound secret and code-fragment guards, local-only mode, provider allow-list and audit of external calls.

## Objective

Deliver the stories below; touch only the owned paths listed in the frontmatter. Executor profile: `sonnet` (code and tests written by Sonnet workers; plan, review, triage and merge in the coordinating session).

## Stories Included

- **outbound-secret-guard**: queries and URLs scanned for secrets before leaving the machine (Must)
- **outbound-code-fragment-guard**: queries containing verbatim repository code rejected (Must)
- **local-only-and-audit**: a mode that disables all external providers and an audit entry per external call (Must)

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

### Enables
- researcher-agent-integration

## Work Branch

`feature/researcher-agent--construction--research-gateway-guard--researcher-agent` (worktree created from `feature/researcher-agent`, CLAUDE.md §3).

## Success Criteria

- [ ] All stories implemented
- [ ] All acceptance criteria and edge cases of the stories covered
- [ ] Tests passing
- [ ] Only owned paths changed

## Notes

- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
