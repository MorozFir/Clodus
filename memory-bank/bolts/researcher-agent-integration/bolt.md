---
id: researcher-agent-integration
unit: researcher-agent
intent: researcher-agent
type: simple-construction-bolt
status: complete
stories:
  - aidlc-agent-delegation
  - cross-client-e2e
created: 2026-10-09T12:40:00.000Z
started: 2026-10-16T12:00:00.000Z
completed: "2026-10-16T12:54:13Z"
current_stage: null
stages_completed: []
requires_bolts:
  - research-installer-setup
  - research-gateway-guard
  - research-gateway-rate-limits
enables_bolts:
  - researcher-docs-guide
requires_units:
  - clodus-skeleton
  - research-gateway
  - research-installer
  - research-report
  - search-benchmark
blocks: false
complexity:
  avg_complexity: 2
  avg_uncertainty: 2
  max_dependencies: 3
  testing_scope: 3
executor: sonnet
work_branch: feature/researcher-agent--construction--researcher-agent-integration--researcher-agent
owned_paths:
  - third_party/specsmd/patches/researcher-delegation.patch
  - third_party/specsmd/UPSTREAM.yaml
  - .specsmd/aidlc/agents/inception-agent.md
  - .specsmd/aidlc/agents/construction-agent.md
  - .specsmd/manifest.yaml
  - memory-bank/intents/researcher-agent/research/e2e/**
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

# Bolt: researcher-agent-integration

## Overview

Delegation patch for AI-DLC agents and cross-client end-to-end check in Claude Code and Codex CLI.

## Objective

Deliver the stories below; touch only the owned paths listed in the frontmatter. Executor profile: `sonnet` (code and tests written by Sonnet workers; plan, review, triage and merge in the coordinating session).

## Stories Included

- **aidlc-agent-delegation**: instructions to delegate external research to the researcher (Must)
- **cross-client-e2e**: the researcher run end-to-end in Claude Code and Codex CLI on benchmark questions (Must)

## Bolt Type

**Type**: simple-construction-bolt
**Definition**: `.specsmd/aidlc/templates/construction/bolt-types/simple-construction-bolt.md`

## Stages

- [ ] **1. plan → implementation-plan.md**
- [ ] **2. implement → implementation-walkthrough.md**
- [ ] **3. test → test-walkthrough.md**

## Dependencies

### Requires
- research-installer-setup
- research-gateway-guard
- research-gateway-rate-limits

### Enables
- researcher-docs-guide

## Work Branch

`feature/researcher-agent--construction--researcher-agent-integration--researcher-agent` (worktree created from `feature/researcher-agent`, CLAUDE.md §3).

## Success Criteria

- [ ] All stories implemented
- [ ] All acceptance criteria and edge cases of the stories covered
- [ ] Tests passing
- [ ] Only owned paths changed

## Notes

- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
