---
id: verification-gates-hooks
unit: verification-gates
intent: verification-agents
type: simple-construction-bolt
status: complete
stories:
  - phase-write-guard-hook
  - bash-command-guard-hook
  - verifier-output-stop-hook
  - session-resume-context-hook
created: 2026-10-05T13:50:00.000Z
started: 2026-10-06T03:08:30.000Z
completed: "2026-10-06T03:34:04Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-06T03:20:00.000Z
    artifact: implementation-plan.md
  - name: implement
    completed: 2026-10-06T03:32:00.000Z
    artifact: implementation-walkthrough.md
  - name: test
    completed: 2026-10-06T03:34:00.000Z
    artifact: test-walkthrough.md
requires_bolts:
  - verification-gates-loop-control
enables_bolts:
  - verified-bolt-type-wiring
requires_units: []
blocks: true
complexity:
  avg_complexity: 3
  avg_uncertainty: 2
  max_dependencies: 2
  testing_scope: 2
executor: sonnet
work_branch: feature/add-verefication-agents--construction--verification-gates-hooks--verification-agents
owned_paths:
  - integrations/specsmd/src/hook/**
  - integrations/specsmd/src/bin/aidlc-hook.ts
  - integrations/specsmd/testdata/verification-gates-hooks/**
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

# Bolt: verification-gates-hooks

## Overview

Implement `aidlc-hook` entrypoints with contract tests.

## Objective

Deliver the stories below as specified in `memory-bank/intents/verification-agents/design.md`; touch only the owned paths listed
in the frontmatter (design section 1). Executor profile: `sonnet`.

## Stories Included

- **phase-write-guard-hook**: `aidlc-hook pre-tool-use` to deny file writes that the current phase or caller role does not allow (Must)
- **bash-command-guard-hook**: `aidlc-hook pre-tool-use` for `Bash` to block guarded writes, premature completion, human-only commands in subagents and non-allowlisted commands of read-only roles (Must)
- **verifier-output-stop-hook**: `aidlc-hook subagent-stop` to keep a verifier or refuter from finishing without a schema-valid output file (Must)
- **session-resume-context-hook**: `aidlc-hook stop` and `aidlc-hook session-start` to prevent silent stops mid-loop and to inject the loop state on resume (Should)

## Bolt Type

**Type**: Simple Construction Bolt
**Definition**: `.specsmd/aidlc/templates/construction/bolt-types/simple-construction-bolt.md`

The verified bolt type is produced by this intent and is not available to its own bolts (design 9.4).

## Stages

- [x] **1. plan**: Complete → implementation-plan.md
- [x] **2. implement**: Complete → source + implementation-walkthrough.md
- [x] **3. test**: Complete → tests + test-walkthrough.md

## Expected Outputs

- `integrations/specsmd/src/hook/**`
- `integrations/specsmd/src/bin/aidlc-hook.ts`

## Dependencies

### Requires
- verification-gates-loop-control

### Enables
- verified-bolt-type-wiring

## Work Branch

`feature/add-verefication-agents--construction--verification-gates-hooks--verification-agents` (worktree created from `feature/add-verefication-agents`, CLAUDE.md §3).

## Success Criteria

- [x] All stories implemented
- [x] All acceptance criteria and edge cases of the stories covered
- [x] Tests passing (`npm run check` where code exists)
- [x] Only owned paths changed
- [x] Code reviewed: final review of the intent, round 1 (verifier and refuter roles run with a `sonnet` override; 25 candidates, 20 triaged, 12 confirmed findings, all fixed in `verifier-agents-calibration` and `verification-gates-review-fixes`)

## Notes

- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
