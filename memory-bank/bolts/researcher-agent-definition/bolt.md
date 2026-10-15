---
id: researcher-agent-definition
unit: researcher-agent
intent: researcher-agent
type: tdd-verified-construction-bolt
status: in-progress
stories:
  - canonical-agent-definition
  - internal-source-research
  - client-form-rendering
created: 2026-10-09T12:40:00Z
started: 2026-10-16T09:00:00Z
completed: null
current_stage: test
stages_completed:
  - name: plan
    completed: 2026-10-16T09:20:00Z
    artifact: vc-01-plan.md
requires_bolts:
  - research-report-contract
enables_bolts:
  - research-installer-setup
requires_units:
  - clodus-skeleton
  - research-report
blocks: false
complexity:
  avg_complexity: 2
  avg_uncertainty: 2
  max_dependencies: 2
  testing_scope: 2
executor: sonnet
work_branch: feature/researcher-agent--construction--researcher-agent-definition--researcher-agent
owned_paths:
  - agents/researcher/**
  - internal/agentdef/**
  - ".claude/agents/researcher.md"
  - ".codex/researcher/**"
  - internal/app/app.go
verification:
  profile: go
  profiles:
    go:
      production_globs:
        - "cmd/**/*.go"
        - "internal/**/*.go"
        - "pkg/**/*.go"
        - "agents/researcher/**"
        - ".claude/agents/researcher.md"
        - ".codex/researcher/**"
  stub_files:
    - internal/agentdef/agentdef.go
    - internal/agentdef/command.go
    - internal/agentdef/module.go
---

# Bolt: researcher-agent-definition

## Overview

Canonical researcher definition, internal-first policy and client form rendering with drift check.

## Objective

Deliver the stories below; touch only the owned paths listed in the frontmatter. Executor profile: `sonnet` (code and tests written by Sonnet workers; plan, review, triage and merge in the coordinating session).

## Stories Included

- **canonical-agent-definition**: one client-neutral definition of the researcher: role, method, tool policy and output contract (Must)
- **internal-source-research**: the researcher to search the repository and `memory-bank/` first and cite `path:line` (Must)
- **client-form-rendering**: `clodus agent render` to produce the Claude Code sub-agent and the Codex CLI form from the canonical definition, and `clodus agent check` to detect drift (Must)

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
- research-report-contract

### Enables
- research-installer-setup

## Work Branch

`feature/researcher-agent--construction--researcher-agent-definition--researcher-agent` (worktree created from `feature/researcher-agent`, CLAUDE.md §3).

## Success Criteria

- [ ] All stories implemented
- [ ] All acceptance criteria and edge cases of the stories covered
- [ ] Tests passing
- [ ] Only owned paths changed

## Notes

- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
