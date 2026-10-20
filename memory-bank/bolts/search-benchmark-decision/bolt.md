---
id: search-benchmark-decision
unit: search-benchmark
intent: researcher-agent
type: spike-bolt
status: complete
stories:
  - free-candidate-set
  - benchmark-runs
  - tool-decision-report
created: 2026-10-09T12:40:00Z
started: 2026-10-10T13:30:00Z
completed: "2026-10-11T00:00:00Z"
current_stage: null
stages_completed:
  - name: explore
    completed: 2026-10-11T00:00:00.000Z
    artifact: spike-exploration.md
  - name: document
    completed: 2026-10-11T00:00:00.000Z
    artifact: spike-report.md
requires_bolts:
  - search-benchmark-harness
enables_bolts:
  - research-gateway-keyless-providers
  - research-gateway-self-hosted-backends
requires_units: []
blocks: false
complexity:
  avg_complexity: 1
  avg_uncertainty: 3
  max_dependencies: 3
  testing_scope: 3
executor: sonnet
work_branch: feature/researcher-agent--construction--search-benchmark-decision--researcher-agent
owned_paths:
  - bench/search/**
  - memory-bank/intents/researcher-agent/research/benchmark/results/**
  - memory-bank/intents/researcher-agent/research/search-tool-decision.md
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

# Bolt: search-benchmark-decision

## Overview

Benchmark runs per class in parallel and the tool decision report.

## Objective

Deliver the stories below; touch only the owned paths listed in the frontmatter. Executor profile: `sonnet` (code and tests written by Sonnet workers; plan, review, triage and merge in the coordinating session).

## Stories Included

- **free-candidate-set**: the benchmark limited to free candidates, self-hosted services runnable locally (Must)
- **benchmark-runs**: the harness executed for all classes and candidates with results committed (Must)
- **tool-decision-report**: a report with the decision matrix, selected primary and fallback tools and free baseline per class (Must)

## Bolt Type

**Type**: spike-bolt
**Definition**: `.specsmd/aidlc/templates/construction/bolt-types/spike-bolt.md`

## Stages

- [x] **1. explore → research notes and harness**
- [x] **2. document → findings and recommendation**

## Dependencies

### Requires
- search-benchmark-harness

### Enables
- research-gateway-keyless-providers
- research-gateway-self-hosted-backends

## Work Branch

`feature/researcher-agent--construction--search-benchmark-decision--researcher-agent` (worktree created from `feature/researcher-agent`, CLAUDE.md §3).

## Success Criteria

- [x] All stories implemented
- [x] All acceptance criteria and edge cases of the stories covered
- [x] Tests passing
- [x] Only owned paths changed

## Notes

- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
