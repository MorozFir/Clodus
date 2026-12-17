---
id: node-toolchain-scaffold
unit: node-toolchain
intent: verification-agents
type: simple-construction-bolt
status: complete
stories:
  - workspace-scaffold
  - upstream-script-dependencies
  - shared-cli-primitives
created: 2026-10-05T13:50:00.000Z
started: 2026-10-05T14:14:00.000Z
completed: "2026-10-05T16:46:07Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-05T14:40:00.000Z
    artifact: implementation-plan.md
  - name: implement
    completed: 2026-10-05T16:40:00.000Z
    artifact: implementation-walkthrough.md
  - name: test
    completed: 2026-10-05T16:44:00.000Z
    artifact: test-walkthrough.md
requires_bolts: []
enables_bolts:
  - specsmd-vendoring-sync-cli
  - verification-gates-ledger
  - verification-gates-test-gates
requires_units: []
blocks: false
complexity:
  avg_complexity: 2
  avg_uncertainty: 1
  max_dependencies: 1
  testing_scope: 1
executor: sonnet
work_branch: feature/add-verefication-agents--construction--node-toolchain-scaffold--verification-agents
owned_paths:
  - package.json
  - package-lock.json
  - .npmrc
  - .gitignore
  - integrations/specsmd/{package.json,tsconfig.json,tsconfig.build.json,eslint.config.js,vitest.config.ts,.prettierrc.json}
  - integrations/specsmd/bin/**
  - integrations/specsmd/src/shared/**
  - integrations/specsmd/testdata/node-toolchain-scaffold/**
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

# Bolt: node-toolchain-scaffold

## Overview

Create the TypeScript workspace, root package files, launchers and shared CLI modules used by every later code bolt.

## Objective

Deliver the stories below as specified in `memory-bank/intents/verification-agents/design.md`; touch only the owned paths listed
in the frontmatter (design section 1). Executor profile: `sonnet`.

## Stories Included

- **workspace-scaffold**: a strict TypeScript workspace package with build, typecheck, lint, format and test scripts (Must)
- **upstream-script-dependencies**: `fs-extra` and `js-yaml` resolvable from `.specsmd/aidlc/scripts/` (Must)
- **shared-cli-primitives**: shared modules for argument parsing, exit codes, logging, errors, subprocess execution, git, atomic writes, locks, frontmatter, hashing and globbing (Must)

## Bolt Type

**Type**: Simple Construction Bolt
**Definition**: `.specsmd/aidlc/templates/construction/bolt-types/simple-construction-bolt.md`

The verified bolt type is produced by this intent and is not available to its own bolts (design 9.4).

## Stages

- [x] **1. plan**: Done → implementation-plan.md
- [x] **2. implement**: Done → source + implementation-walkthrough.md
- [x] **3. test**: Done → tests + test-walkthrough.md

## Expected Outputs

- Root `package.json`, `package-lock.json`, `.npmrc`, `.gitignore` entries (root `check` runs `aidlc-sync verify` only when `dist/bin/aidlc-sync.js` exists; approved by the coordinator)
- `integrations/specsmd/` package skeleton with `bin` launchers
- `integrations/specsmd/src/shared/**` with tests

## Dependencies

### Requires
- None

### Enables
- specsmd-vendoring-sync-cli
- verification-gates-ledger
- verification-gates-test-gates

## Work Branch

`feature/add-verefication-agents--construction--node-toolchain-scaffold--verification-agents` (worktree created from `feature/add-verefication-agents`, CLAUDE.md §3).

## Success Criteria

- [x] All stories implemented
- [x] All acceptance criteria and edge cases of the stories covered
- [x] Tests passing (`npm run check` where code exists)
- [x] Only owned paths changed
- [x] Code reviewed: final review of the intent, round 1 (verifier and refuter roles run with a `sonnet` override; 25 candidates, 20 triaged, 12 confirmed findings, all fixed in `verifier-agents-calibration` and `verification-gates-review-fixes`)

## Notes

- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
