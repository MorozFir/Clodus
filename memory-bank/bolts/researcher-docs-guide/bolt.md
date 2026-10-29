---
id: researcher-docs-guide
unit: researcher-docs
intent: researcher-agent
type: simple-construction-bolt
status: complete
stories:
  - researcher-docs-bilingual
  - readme-researcher-section
created: 2026-10-09T12:40:00.000Z
started: 2026-10-16T13:00:00.000Z
completed: "2026-10-16T13:06:02Z"
current_stage: null
stages_completed: []
requires_bolts:
  - researcher-agent-integration
enables_bolts: []
requires_units:
  - clodus-skeleton
  - research-gateway
  - research-installer
  - research-report
  - researcher-agent
  - search-benchmark
blocks: false
complexity:
  avg_complexity: 1
  avg_uncertainty: 1
  max_dependencies: 1
  testing_scope: 1
executor: sonnet
work_branch: feature/researcher-agent--construction--researcher-docs-guide--researcher-agent
owned_paths:
  - docs/en/research/**
  - docs/ru/research/**
  - README.md
  - README.ru.md
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

# Bolt: researcher-docs-guide

## Overview

Bilingual documentation and README sections.

## Objective

Deliver the stories below; touch only the owned paths listed in the frontmatter. Executor profile: `sonnet` (code and tests written by Sonnet workers; plan, review, triage and merge in the coordinating session).

## Stories Included

- **researcher-docs-bilingual**: documentation in `docs/en/research/` and `docs/ru/research/` (Must)
- **readme-researcher-section**: a researcher section in `README.md` and `README.ru.md` (Must)

## Bolt Type

**Type**: simple-construction-bolt
**Definition**: `.specsmd/aidlc/templates/construction/bolt-types/simple-construction-bolt.md`

## Stages

- [ ] **1. plan → implementation-plan.md**
- [ ] **2. implement → implementation-walkthrough.md**
- [ ] **3. test → test-walkthrough.md**

## Dependencies

### Requires
- researcher-agent-integration

### Enables
- None

## Work Branch

`feature/researcher-agent--construction--researcher-docs-guide--researcher-agent` (worktree created from `feature/researcher-agent`, CLAUDE.md §3).

## Success Criteria

- [ ] All stories implemented
- [ ] All acceptance criteria and edge cases of the stories covered
- [ ] Tests passing
- [ ] Only owned paths changed

## Notes

- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
