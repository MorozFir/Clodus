---
id: node-toolchain-scaffold
unit: node-toolchain
intent: verification-agents
type: simple-construction-bolt
status: in-progress
stories: [workspace-scaffold, upstream-script-dependencies, shared-cli-primitives]
created: 2026-10-05T13:50:00Z
started: 2026-10-05T14:14:00Z
completed: null
current_stage: implement
stages_completed:
  - name: plan
    completed: 2026-10-05T14:40:00Z
    artifact: implementation-plan.md

# Bolt Dependencies (for execution ordering)
requires_bolts: []
enables_bolts: [specsmd-vendoring-sync-cli, verification-gates-ledger, verification-gates-test-gates]
requires_units: []
blocks: false

# Complexity Assessment (aggregate of included stories)
complexity:
  avg_complexity: 2
  avg_uncertainty: 1
  max_dependencies: 1
  testing_scope: 1

# Execution (project extension, preserved by bolt-complete.cjs)
executor: sonnet
work_branch: feature/add-verefication-agents--construction--node-toolchain-scaffold--verification-agents
owned_paths:
  - "package.json"
  - "package-lock.json"
  - ".npmrc"
  - ".gitignore"
  - "integrations/specsmd/{package.json,tsconfig.json,tsconfig.build.json,eslint.config.js,vitest.config.ts,.prettierrc.json}"
  - "integrations/specsmd/bin/**"
  - "integrations/specsmd/src/shared/**"
  - "integrations/specsmd/testdata/node-toolchain-scaffold/**"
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
- [ ] **2. implement**: Pending → source + implementation-walkthrough.md
- [ ] **3. test**: Pending → tests + test-walkthrough.md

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

- [ ] All stories implemented
- [ ] All acceptance criteria and edge cases of the stories covered
- [ ] Tests passing (`npm run check` where code exists)
- [ ] Only owned paths changed
- [ ] Code reviewed

## Notes

- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
