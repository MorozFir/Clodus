---
id: verification-gates-ledger
unit: verification-gates
intent: verification-agents
type: simple-construction-bolt
status: complete
stories:
  - findings-schema-validation
  - fingerprint-and-dedup
  - ledger-state-machine
  - triage-vote-tally
  - review-findings-render
created: 2026-10-05T13:50:00.000Z
started: 2026-10-05T16:52:00.000Z
completed: "2026-10-05T21:44:46Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-05T16:56:00.000Z
    artifact: implementation-plan.md
  - name: implement
    completed: 2026-10-05T21:43:00.000Z
    artifact: implementation-walkthrough.md
  - name: test
    completed: 2026-10-05T21:44:30.000Z
    artifact: test-walkthrough.md
requires_bolts:
  - node-toolchain-scaffold
enables_bolts:
  - verification-gates-loop-control
requires_units: []
blocks: true
complexity:
  avg_complexity: 3
  avg_uncertainty: 1
  max_dependencies: 1
  testing_scope: 2
executor: sonnet
work_branch: feature/add-verefication-agents--construction--verification-gates-ledger--verification-agents
owned_paths:
  - integrations/specsmd/src/gate/ledger/**
  - integrations/specsmd/src/schema/{findings,ledger,verdict}.schema.json
  - integrations/specsmd/testdata/verification-gates-ledger/**
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

# Bolt: verification-gates-ledger

## Overview

Implement the findings ledger library: validation, fingerprints, forward-only state machine, triage plan and tally, Markdown render.

## Objective

Deliver the stories below as specified in `memory-bank/intents/verification-agents/design.md`; touch only the owned paths listed
in the frontmatter (design section 1). Executor profile: `sonnet`.

## Stories Included

- **findings-schema-validation**: every verifier report and refuter verdict validated against `aidlc-findings/v1` and `aidlc-verdict/v1` (Must)
- **fingerprint-and-dedup**: stable fingerprints, groups and deduplication of findings across roles and rounds (Must)
- **ledger-state-machine**: a forward-only findings ledger `verification/findings.json` with statuses `OPEN -> FIXED | REFUTED | ACCEPTED` (Must)
- **triage-vote-tally**: a triage plan of which findings need refuter verdicts and a deterministic tally of those verdicts (Must)
- **review-findings-render**: `review-findings.md` rendered deterministically from the ledger (Must)

## Bolt Type

**Type**: Simple Construction Bolt
**Definition**: `.specsmd/aidlc/templates/construction/bolt-types/simple-construction-bolt.md`

The verified bolt type is produced by this intent and is not available to its own bolts (design 9.4).

## Stages

- [x] **1. plan**: Done → implementation-plan.md
- [x] **2. implement**: Done → source + implementation-walkthrough.md
- [x] **3. test**: Done → tests + test-walkthrough.md

## Expected Outputs

- `integrations/specsmd/src/gate/ledger/**`
- Schemas `findings`, `ledger`, `verdict`
- Golden and property tests

## Dependencies

### Requires
- node-toolchain-scaffold

### Enables
- verification-gates-loop-control

## Work Branch

`feature/add-verefication-agents--construction--verification-gates-ledger--verification-agents` (worktree created from `feature/add-verefication-agents`, CLAUDE.md §3).

## Success Criteria

- [x] All stories implemented
- [x] All acceptance criteria and edge cases of the stories covered
- [x] Tests passing (`npm run check` where code exists)
- [x] Only owned paths changed
- [x] Code reviewed: final review of the intent, round 1 (verifier and refuter roles run with a `sonnet` override; 25 candidates, 20 triaged, 12 confirmed findings, all fixed in `verifier-agents-calibration` and `verification-gates-review-fixes`)

## Notes

- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
