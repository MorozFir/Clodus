---
id: research-gateway-self-hosted-backends
unit: research-gateway
intent: researcher-agent
type: tdd-verified-construction-bolt
status: complete
stories:
  - self-hosted-extraction-backends
created: 2026-10-10T13:00:00.000Z
started: 2026-10-15T09:00:00.000Z
completed: "2026-10-15T22:50:50Z"
current_stage: null
stages_completed: []
requires_bolts:
  - research-gateway-routing
  - research-gateway-fetch-charset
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
work_branch: feature/researcher-agent--construction--research-gateway-self-hosted-backends--researcher-agent
owned_paths:
  - internal/research/fetch/backends/**
verification:
  profile: go
  stub_files:
    - internal/research/fetch/backends/errors.go
    - internal/research/fetch/backends/searxng.go
    - internal/research/fetch/backends/local_extract.go
    - internal/research/fetch/backends/defaults.go
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

# Bolt: research-gateway-self-hosted-backends

## Overview

SearXNG provider and local extraction as selected by the approved decision report; Crawl4AI and Firecrawl are not in the first release.

## Objective

Deliver the stories below; touch only the owned paths listed in the frontmatter. Executor profile: `sonnet` (code and tests written by Sonnet workers; plan, review, triage and merge in the coordinating session).

## Stories Included

- **self-hosted-extraction-backends**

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
- research-gateway-fetch-charset
- search-benchmark-decision

### Enables
- research-installer-setup

## Work Branch

`feature/researcher-agent--construction--research-gateway-self-hosted-backends--researcher-agent` (worktree created from `feature/researcher-agent`, CLAUDE.md §3).

## Success Criteria

- [ ] All stories implemented
- [ ] All acceptance criteria and edge cases of the stories covered
- [ ] Tests passing
- [ ] Only owned paths changed

## Notes

- Created by the scope change of 2026-10-10 (free search only, self-hosted first).
- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
