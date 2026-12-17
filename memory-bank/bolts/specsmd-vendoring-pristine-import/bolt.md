---
id: specsmd-vendoring-pristine-import
unit: specsmd-vendoring
intent: verification-agents
type: simple-construction-bolt
status: complete
stories:
  - import-pristine-upstream
  - write-provenance-manifest
created: '2026-10-05T13:50:00Z'
started: '2026-10-05T14:13:50Z'
completed: '2026-10-05T14:15:54Z'
current_stage: null
stages_completed:
  - name: plan
    completed: '2026-10-05T14:14:04Z'
    artifact: implementation-plan.md
  - name: implement
    completed: '2026-10-05T14:15:39Z'
    artifact: implementation-walkthrough.md
  - name: test
    completed: '2026-10-05T14:15:54Z'
    artifact: test-walkthrough.md
requires_bolts: []
enables_bolts:
  - specsmd-vendoring-patch-set
requires_units: []
blocks: false
complexity:
  avg_complexity: 1
  avg_uncertainty: 1
  max_dependencies: 2
  testing_scope: 1
executor: sonnet
work_branch: feature/add-verefication-agents--construction--specsmd-vendoring-pristine-import--verification-agents
owned_paths:
  - vendor/specsmd/aidlc/**
  - vendor/specsmd/UPSTREAM.yaml (initial)
  - .gitattributes
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

# Bolt: specsmd-vendoring-pristine-import

## Overview

Import upstream `src/flows/aidlc` v0.1.74 byte-identically and write the provenance manifest.

## Objective

Deliver the stories below as specified in `memory-bank/intents/verification-agents/design.md`; touch only the owned paths listed
in the frontmatter (design section 1). Executor profile: `sonnet`.

## Stories Included

- **import-pristine-upstream**: only upstream `src/flows/aidlc` at `v0.1.74` copied byte-identically into `vendor/specsmd/aidlc/` (Must)
- **write-provenance-manifest**: `vendor/specsmd/UPSTREAM.yaml` describing provenance, files, mapping, patches and overlay (Must)

## Bolt Type

**Type**: Simple Construction Bolt
**Definition**: `.specsmd/aidlc/templates/construction/bolt-types/simple-construction-bolt.md`

The verified bolt type is produced by this intent and is not available to its own bolts (design 9.4).

## Stages

- [x] **1. plan**: Done → implementation-plan.md
- [x] **2. implement**: Done → source + implementation-walkthrough.md
- [x] **3. test**: Done → tests + test-walkthrough.md

## Expected Outputs

- `vendor/specsmd/aidlc/` (66 files)
- `vendor/specsmd/UPSTREAM.yaml`
- `.gitattributes`

## Dependencies

### Requires
- None

### Enables
- specsmd-vendoring-patch-set

## Work Branch

`feature/add-verefication-agents--construction--specsmd-vendoring-pristine-import--verification-agents` (worktree created from `feature/add-verefication-agents`, CLAUDE.md §3).

## Success Criteria

- [x] All stories implemented
- [x] All acceptance criteria and edge cases of the stories covered
- [x] Tests passing (no `npm run check` on this branch; `verify-pristine-import.sh` 12/12)
- [x] Only owned paths changed
- [x] Code reviewed: final review of the intent, round 1 (verifier and refuter roles run with a `sonnet` override; 25 candidates, 20 triaged, 12 confirmed findings, all fixed in `verifier-agents-calibration` and `verification-gates-review-fixes`)

## Notes

- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
