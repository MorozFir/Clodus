---
id: verified-bolt-type-wiring
unit: verified-bolt-type
intent: verification-agents
type: simple-construction-bolt
status: complete
stories:
  - hooks-settings-wiring
  - project-verification-config
  - loop-e2e-scenarios
created: 2026-10-05T13:50:00.000Z
started: "2026-10-06T07:45:00Z"
completed: "2026-10-06T08:20:50Z"
current_stage: null
stages_completed:
  - name: plan
    completed: "2026-10-06T07:52:00Z"
    artifact: implementation-plan.md
  - name: implement
    completed: "2026-10-06T08:12:00Z"
    artifact: implementation-walkthrough.md
  - name: test
    completed: "2026-10-06T08:19:30Z"
    artifact: test-walkthrough.md
requires_bolts:
  - verification-gates-hooks
  - verified-bolt-type-definition
enables_bolts:
  - verification-docs-loop
requires_units: []
blocks: true
complexity:
  avg_complexity: 2
  avg_uncertainty: 2
  max_dependencies: 2
  testing_scope: 3
executor: sonnet
work_branch: feature/add-verefication-agents--construction--verified-bolt-type-wiring--verification-agents
owned_paths:
  - .claude/settings.json
  - memory-bank/verification.yaml
  - integrations/specsmd/test/e2e/**
extra_paths:
  - integrations/specsmd/src/gate/tests/green.ts (+ tests)
  - integrations/specsmd/src/gate/loop/complete-check.ts (+ tests)
  - integrations/specsmd/src/gate/tests/test-scan.ts (+ tests)
  - memory-bank/intents/verification-agents/design.md
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

# Bolt: verified-bolt-type-wiring

## Overview

Wire hooks in `.claude/settings.json`, add `memory-bank/verification.yaml`, and prove the loop with E2E scenarios.

## Objective

Deliver the stories below as specified in `memory-bank/intents/verification-agents/design.md`; touch only the owned paths listed
in the frontmatter (design section 1). Executor profile: `sonnet`.

## Stories Included

- **hooks-settings-wiring**: `.claude/settings.json` hooks for `PreToolUse`, `SubagentStop`, `Stop`, `SessionStart` calling `aidlc-hook` (Must)
- **project-verification-config**: `memory-bank/verification.yaml` with `go` and `ts` profiles, thresholds, loop limits and exclusions (Must)
- **loop-e2e-scenarios**: end-to-end scenario tests of the whole loop with scripted role outputs (Must)

## Bolt Type

**Type**: Simple Construction Bolt
**Definition**: `.specsmd/aidlc/templates/construction/bolt-types/simple-construction-bolt.md`

The verified bolt type is produced by this intent and is not available to its own bolts (design 9.4).

## Stages

- [x] **1. plan**: Done → implementation-plan.md
- [x] **2. implement**: Done → source + implementation-walkthrough.md
- [x] **3. test**: Done → tests + test-walkthrough.md

## Expected Outputs

- `.claude/settings.json`
- `memory-bank/verification.yaml`
- `integrations/specsmd/test/e2e/**`

## Dependencies

### Requires
- verification-gates-hooks
- verified-bolt-type-definition

### Enables
- verification-docs-loop

## Work Branch

`feature/add-verefication-agents--construction--verified-bolt-type-wiring--verification-agents` (worktree created from `feature/add-verefication-agents`, CLAUDE.md §3).

## Success Criteria

- [x] All stories implemented
- [x] All acceptance criteria and edge cases of the stories covered
- [x] Tests passing (`npm run check` where code exists)
- [x] Only owned paths changed
- [x] Code reviewed: final review of the intent, round 1 (verifier and refuter roles run with a `sonnet` override; 25 candidates, 20 triaged, 12 confirmed findings, all fixed in `verifier-agents-calibration` and `verification-gates-review-fixes`)

## Notes

- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
