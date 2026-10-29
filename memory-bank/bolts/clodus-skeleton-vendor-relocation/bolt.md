---
id: clodus-skeleton-vendor-relocation
unit: clodus-skeleton
intent: researcher-agent
type: simple-construction-bolt
status: complete
stories:
  - relocate-specsmd-vendor-dir
created: 2026-10-09T13:00:20Z
started: 2026-10-09T13:30:00Z
completed: 2026-10-09T15:00:00Z
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-09T13:35:00Z
    artifact: implementation-plan.md
  - name: implement
    completed: 2026-10-09T14:00:00Z
    artifact: implementation-walkthrough.md
  - name: test
    completed: 2026-10-09T15:00:00Z
    artifact: test-walkthrough.md
requires_bolts: []
enables_bolts:
  - clodus-skeleton-foundation
requires_units: []
blocks: true
complexity:
  avg_complexity: 1
  avg_uncertainty: 1
  max_dependencies: 2
  testing_scope: 2
executor: sonnet
work_branch: feature/researcher-agent--construction--clodus-skeleton-vendor-relocation--researcher-agent
owned_paths:
  - vendor/**
  - third_party/**
  - integrations/specsmd/src/vendor/**
  - integrations/specsmd/src/shared/git.test.ts
  - integrations/specsmd/src/bin/**
  - integrations/specsmd/testdata/**
  - .gitattributes
  - README.md
  - README.ru.md
  - docs/en/aidlc/**
  - docs/ru/aidlc/**
  - memory-bank/intents/researcher-agent/**
  - memory-bank/bolts/researcher-agent-integration/bolt.md
  - memory-bank/verification-calibration/corpus/go.mod
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

# Bolt: clodus-skeleton-vendor-relocation

## Overview

Move the pristine specs.md copy from `vendor/specsmd/` to `third_party/specsmd/`, because a root `vendor/`
directory is treated by the Go toolchain as the module vendor directory and breaks every `go` command once the
root `go.mod` has requirements (escalation from `clodus-skeleton-foundation`, decision of 2026-10-09: relocate now).

## Objective

Deliver the story below; touch only the owned paths. Executor profile: `sonnet`.

## Stories Included

- **relocate-specsmd-vendor-dir**: the pristine specs.md copy moved to `third_party/specsmd/` (Must)

## Bolt Type

**Type**: simple-construction-bolt (override of the unit default: mechanical path change covered by the existing tests)
**Definition**: `.specsmd/aidlc/templates/construction/bolt-types/simple-construction-bolt.md`

## Stages

- [x] **1. plan** → implementation-plan.md
- [x] **2. implement** → implementation-walkthrough.md
- [x] **3. test** → test-walkthrough.md

## Dependencies

### Requires
- None

### Enables
- clodus-skeleton-foundation

## Work Branch

`feature/researcher-agent--construction--clodus-skeleton-vendor-relocation--researcher-agent` (worktree created from `feature/researcher-agent`, CLAUDE.md §3).

## Success Criteria

- [x] All stories implemented
- [x] `npm run check` and `aidlc-sync verify` pass
- [x] Only owned paths changed

## Notes

- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
