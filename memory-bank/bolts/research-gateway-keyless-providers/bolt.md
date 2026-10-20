---
id: research-gateway-keyless-providers
unit: research-gateway
intent: researcher-agent
type: tdd-verified-construction-bolt
status: complete
stories:
  - keyless-baseline-providers
created: 2026-10-09T12:40:00.000Z
started: 2026-10-15T09:00:00.000Z
completed: "2026-10-16T01:02:17Z"
current_stage: null
stages_completed: []
requires_bolts:
  - research-gateway-routing
  - search-benchmark-decision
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
work_branch: feature/researcher-agent--construction--research-gateway-keyless-providers--researcher-agent
owned_paths:
  - internal/research/providers/free/**
  - internal/research/config/defaults.yaml
  - internal/research/config/embed.go
  - internal/research/config/defaults_test.go
  - internal/research/module.go
verification:
  profile: go
  production_globs:
    - cmd/**/*.go
    - internal/**/*.go
    - pkg/**/*.go
    - internal/research/config/defaults.yaml
  stub_files:
    - internal/research/providers/free/free.go
    - internal/research/providers/free/arxiv.go
    - internal/research/providers/free/deepwiki.go
    - internal/research/providers/free/context7.go
    - internal/research/providers/free/githubsearch.go
    - internal/research/config/defaults.yaml
    - internal/research/config/embed.go
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

# Bolt: research-gateway-keyless-providers

## Overview

Keyless baseline provider adapters selected by the decision report.

## Objective

Deliver the stories below; touch only the owned paths listed in the frontmatter. Executor profile: `sonnet` (code and tests written by Sonnet workers; plan, review, triage and merge in the coordinating session).

## Stories Included

- **keyless-baseline-providers**: the keyless providers selected by the decision report implemented (Must)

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

### Enables
- research-installer-setup

## Work Branch

`feature/researcher-agent--construction--research-gateway-keyless-providers--researcher-agent` (worktree created from `feature/researcher-agent`, CLAUDE.md §3).

## Success Criteria

- [ ] All stories implemented
- [ ] All acceptance criteria and edge cases of the stories covered
- [ ] Tests passing
- [ ] Only owned paths changed

## Notes

- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
