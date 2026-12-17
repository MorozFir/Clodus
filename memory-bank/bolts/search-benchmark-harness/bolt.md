---
id: search-benchmark-harness
unit: search-benchmark
intent: researcher-agent
type: spike-bolt
status: complete
stories:
  - benchmark-question-set
  - benchmark-harness
  - benchmark-scoring
created: 2026-10-09T12:40:00.000Z
started: 2026-10-09T12:31:20.000Z
completed: "2026-10-09T12:57:41Z"
current_stage: null
stages_completed:
  - name: explore
    completed: 2026-10-09T12:57:41.000Z
    artifact: spike-exploration.md
    time_spent: 4h
  - name: document
    completed: 2026-10-09T12:57:41.000Z
    artifact: spike-report.md
requires_bolts: []
enables_bolts:
  - search-benchmark-decision
requires_units: []
time_box: 8h
blocks: false
complexity:
  avg_complexity: 2
  avg_uncertainty: 3
  max_dependencies: 3
  testing_scope: 2
executor: sonnet
work_branch: feature/researcher-agent--construction--search-benchmark-harness--researcher-agent
owned_paths:
  - bench/search/**
  - memory-bank/intents/researcher-agent/research/benchmark/questions/**
  - memory-bank/intents/researcher-agent/research/benchmark/method.md
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

# Bolt: search-benchmark-harness

## Overview

Question set, standalone harness for all candidates and the scoring method.

## Objective

Deliver the stories below; touch only the owned paths listed in the frontmatter. Executor profile: `sonnet` (code and tests written by Sonnet workers; plan, review, triage and merge in the coordinating session).

## Stories Included

- **benchmark-question-set**: a fixed set of research questions per source class with reference answers and sources (Must)
- **benchmark-harness**: a harness that runs each candidate tool on each applicable question and records raw results (Must)
- **benchmark-scoring**: each result scored on accuracy/completeness, citation correctness, freshness, cost and latency by a documented method (Must)

## Bolt Type

**Type**: spike-bolt
**Definition**: `.specsmd/aidlc/templates/construction/bolt-types/spike-bolt.md`

## Stages

- [x] **1. explore → research notes and harness**
- [x] **2. document → findings and recommendation**

## Dependencies

### Requires
- None

### Enables
- search-benchmark-decision

## Work Branch

`feature/researcher-agent--construction--search-benchmark-harness--researcher-agent` (worktree created from `feature/researcher-agent`, CLAUDE.md §3).

## Success Criteria

- [x] All stories implemented
- [x] All acceptance criteria and edge cases of the stories covered
- [x] Tests passing
- [x] Only owned paths changed

## Notes

- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
