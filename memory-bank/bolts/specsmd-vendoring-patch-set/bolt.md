---
id: specsmd-vendoring-patch-set
unit: specsmd-vendoring
intent: verification-agents
type: simple-construction-bolt
status: complete
stories:
  - symbolic-ids-patch
  - stale-paths-patch
  - agent-frontmatter-patch
created: 2026-10-05T13:50:00.000Z
started: 2026-10-05T21:58:19.000Z
completed: "2026-10-06T02:44:30Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-05T22:00:00.000Z
    artifact: implementation-plan.md
  - name: implement
    completed: 2026-10-06T02:42:23.000Z
    artifact: implementation-walkthrough.md
  - name: test
    completed: 2026-10-06T02:44:00.000Z
    artifact: test-walkthrough.md
requires_bolts:
  - specsmd-vendoring-pristine-import
  - specsmd-vendoring-sync-cli
enables_bolts:
  - verification-docs-methodology
requires_units: []
blocks: true
complexity:
  avg_complexity: 2
  avg_uncertainty: 1
  max_dependencies: 2
  testing_scope: 2
executor: opus
work_branch: feature/add-verefication-agents--construction--specsmd-vendoring-patch-set--verification-agents
owned_paths:
  - vendor/specsmd/patches/**
  - vendor/specsmd/UPSTREAM.yaml (patches section)
  - .specsmd/manifest.yaml
  - .specsmd/aidlc/** (mapped files only)
  - .claude/commands/specsmd-*.md
  - .claude/agents/specsmd-*.md
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

# Bolt: specsmd-vendoring-patch-set

## Overview

Record the three upstream patches and materialize `.specsmd/aidlc` and `.claude/*/specsmd-*` from pristine + patches.

## Objective

Deliver the stories below as specified in `memory-bank/intents/verification-agents/design.md`; touch only the owned paths listed
in the frontmatter (design section 1). Executor profile: `opus`.

## Stories Included

- **symbolic-ids-patch**: all materialized AI-DLC files to use symbolic ids (`{intent-slug}`, `{unit-slug}`, `{story-slug}`, `{unit-slug}-{bolt-slug}`) (Must)
- **stale-paths-patch**: command and agent files to reference paths that exist in the installed layout (Must)
- **agent-frontmatter-patch**: `.claude/agents/specsmd-*.md` to carry the required `name` frontmatter (Must)

## Bolt Type

**Type**: Simple Construction Bolt
**Definition**: `.specsmd/aidlc/templates/construction/bolt-types/simple-construction-bolt.md`

The verified bolt type is produced by this intent and is not available to its own bolts (design 9.4).

## Stages

- [x] **1. plan**: Complete → implementation-plan.md
- [x] **2. implement**: Complete → patches + implementation-walkthrough.md
- [x] **3. test**: Complete → checks/patch-set.test.mjs + test-walkthrough.md

## Expected Outputs

- `vendor/specsmd/patches/*.patch`
- Manifest patch entries
- Materialized `.specsmd/**`, `.claude/{commands,agents}/specsmd-*.md`

## Dependencies

### Requires
- specsmd-vendoring-pristine-import
- specsmd-vendoring-sync-cli

### Enables
- verification-docs-methodology

## Work Branch

`feature/add-verefication-agents--construction--specsmd-vendoring-patch-set--verification-agents` (worktree created from `feature/add-verefication-agents`, CLAUDE.md §3).

## Success Criteria

- [x] All stories implemented
- [x] All acceptance criteria and edge cases of the stories covered
- [x] Tests passing (`npm run check` where code exists)
- [x] Only owned paths changed
- [x] Code reviewed: final review of the intent, round 1 (verifier and refuter roles run with a `sonnet` override; 25 candidates, 20 triaged, 12 confirmed findings, all fixed in `verifier-agents-calibration` and `verification-gates-review-fixes`)

## Notes

- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
