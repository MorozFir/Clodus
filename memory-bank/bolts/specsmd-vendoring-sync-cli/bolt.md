---
id: specsmd-vendoring-sync-cli
unit: specsmd-vendoring
intent: verification-agents
type: simple-construction-bolt
status: complete
stories:
  - verify-pristine-and-drift
  - materialize-from-pristine
  - upgrade-with-three-way-merge
  - record-and-rebase-patches
  - sync-doctor-checks
created: 2026-10-05T13:50:00.000Z
started: 2026-10-05T16:51:00.000Z
completed: "2026-10-05T21:55:46Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-05T16:55:00.000Z
    artifact: implementation-plan.md
  - name: implement
    completed: 2026-10-05T21:50:00.000Z
    artifact: implementation-walkthrough.md
  - name: test
    completed: 2026-10-05T21:55:40.000Z
    artifact: test-walkthrough.md
requires_bolts:
  - node-toolchain-scaffold
enables_bolts:
  - specsmd-vendoring-patch-set
requires_units: []
blocks: true
complexity:
  avg_complexity: 3
  avg_uncertainty: 2
  max_dependencies: 2
  testing_scope: 2
executor: sonnet
work_branch: feature/add-verefication-agents--construction--specsmd-vendoring-sync-cli--verification-agents
owned_paths:
  - integrations/specsmd/src/vendor/**
  - integrations/specsmd/src/bin/aidlc-sync.ts
  - integrations/specsmd/testdata/specsmd-vendoring-sync-cli/**
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

# Bolt: specsmd-vendoring-sync-cli

## Overview

Implement `aidlc-sync` (status, verify, doctor, materialize, patch, upgrade with continue/abort) with fixture-based tests.

## Objective

Deliver the stories below as specified in `memory-bank/intents/verification-agents/design.md`; touch only the owned paths listed
in the frontmatter (design section 1). Executor profile: `sonnet`.

## Stories Included

- **verify-pristine-and-drift**: `aidlc-sync verify` to prove pristine integrity, patch applicability, absence of drift and overlay collisions (Must)
- **materialize-from-pristine**: `aidlc-sync materialize` to write all mapped targets from pristine + patches and the upstream-format `.specsmd/manifest.yaml` (Must)
- **upgrade-with-three-way-merge**: `aidlc-sync upgrade --ref <tag>` to rebase every recorded patch onto the new upstream with `git merge-file` and surface conflicts (Must)
- **record-and-rebase-patches**: `aidlc-sync patch record|list|drop` to capture local changes of upstream-named files as named, ordered patches (Must)
- **sync-doctor-checks**: `aidlc-sync status` and `aidlc-sync doctor` (Must)

## Bolt Type

**Type**: Simple Construction Bolt
**Definition**: `.specsmd/aidlc/templates/construction/bolt-types/simple-construction-bolt.md`

The verified bolt type is produced by this intent and is not available to its own bolts (design 9.4).

## Stages

- [x] **1. plan**: Complete → implementation-plan.md
- [x] **2. implement**: Complete → source + implementation-walkthrough.md
- [x] **3. test**: Complete → tests + test-walkthrough.md

## Expected Outputs

- `integrations/specsmd/src/vendor/**`
- `integrations/specsmd/src/bin/aidlc-sync.ts`
- Tests and fixtures

## Dependencies

### Requires
- node-toolchain-scaffold

### Enables
- specsmd-vendoring-patch-set

## Work Branch

`feature/add-verefication-agents--construction--specsmd-vendoring-sync-cli--verification-agents` (worktree created from `feature/add-verefication-agents`, CLAUDE.md §3).

## Success Criteria

- [ ] All stories implemented
- [ ] All acceptance criteria and edge cases of the stories covered
- [ ] Tests passing (`npm run check` where code exists)
- [ ] Only owned paths changed
- [x] Code reviewed: final review of the intent, round 1 (verifier and refuter roles run with a `sonnet` override; 25 candidates, 20 triaged, 12 confirmed findings, all fixed in `verifier-agents-calibration` and `verification-gates-review-fixes`)

## Notes

- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
