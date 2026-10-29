---
id: verifier-agents-tuning
unit: verifier-agents
intent: verification-agents
type: simple-construction-bolt
status: complete
stories:
  - functional-severity-root-cause
  - refuter-coverage-severity
  - calibration-corpus-label-review
  - verifier-calibration-rerun
  - calibration-results-docs
created: 2026-10-08T15:33:48.000Z
started: 2026-10-08T15:36:00.000Z
completed: "2026-10-08T17:47:30Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-08T15:38:11.000Z
    artifact: implementation-plan.md
  - name: implement
    completed: 2026-10-08T17:47:28.000Z
    artifact: implementation-walkthrough.md
  - name: test
    completed: 2026-10-08T17:47:30.000Z
    artifact: test-walkthrough.md
requires_bolts:
  - verifier-agents-calibration
  - verification-gates-review-fixes
enables_bolts: []
requires_units: []
blocks: false
complexity:
  avg_complexity: 2
  avg_uncertainty: 3
  max_dependencies: 2
  testing_scope: 3
executor: opus
work_branch: feature/add-verefication-agents--construction--verifier-agents-tuning--verification-agents
owned_paths:
  - .claude/agents/aidlc-functional-verifier.md
  - .claude/agents/aidlc-edge-case-auditor.md
  - .claude/agents/aidlc-finding-refuter.md
  - .claude/skills/aidlc-findings-format/**
  - .claude/skills/aidlc-edge-case-taxonomy/**
  - memory-bank/verification-calibration/**
  - docs/en/verification/roles.md
  - docs/ru/verification/roles.md
  - memory-bank/bolts/verifier-agents-*/checks/**
  - memory-bank/bolts/verification-docs-loop/checks/docs.test.mjs
  - docs/en/verification/configuration.md
  - docs/ru/verification/configuration.md
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

# Bolt: verifier-agents-tuning

## Overview

Tuning of the functional verifier and the finding refuter after calibration run 1
(`memory-bank/verification-calibration/reports/2026-10-06-calibration.md`), label review of the corpus, calibration
run 2 with a comparison to run 1, and the calibration status in the roles reference.

## Objective

Deliver the stories below as specified in `memory-bank/intents/verification-agents/design.md` sections 5.4, 5.6 and 5.9;
touch only the owned paths listed in the frontmatter (design section 1). Role rule changes are test-first: the role
acceptance checks are extended first and observed failing, then the role definitions and skills are changed.
Executor profile: `opus`.

Inputs: report 2026-10-06 (sections "Results against the thresholds", "Findings for label review: proposed labels",
"Recommendation") and the role assessment of the final review of the intent, round 1.

Human decisions (through the coordinator, 2026-10-08): keep thresholds recall >= 0.7 and precision >= 0.8 on clean
controls; keep `tdd-verified-construction-bolt` as the default bolt type; tune now. The coordinator accepts the proposed
labels of the report 2026-10-06 on the human's behalf; the fence-closing finding of `clean-heading-anchors` stays
debatable (counted neither as a false nor as a true positive).

Owned path notes:
- `memory-bank/bolts/verifier-agents-*/checks/**`: only where a role check must follow an approved rule change.
- `memory-bank/bolts/verification-docs-loop/checks/docs.test.mjs`: coordinator-approved; only the `pending` assertion
  of the calibration test is replaced by assertions for both report links and the result values.
- `docs/{en,ru}/verification/configuration.md`: coordinator-approved; the link to section 3.6 uses one explicit anchor
  in both languages, so the documentation check "same inline code and links per section" passes.

## Stories Included

- **functional-severity-root-cause**: severity of coverage findings and one finding per root cause in the functional role (Must)
- **refuter-coverage-severity**: severity adjustment of coverage findings and the backstop rule in the refuter role (Must)
- **calibration-corpus-label-review**: accepted labels of report 2026-10-06 applied to the corpus (Should)
- **verifier-calibration-rerun**: calibration run 2 and a dated report compared with run 1 (Should)
- **calibration-results-docs**: calibration status in the roles reference replaced by the results of both runs (Should)

## Bolt Type

**Type**: Simple Construction Bolt
**Definition**: `.specsmd/aidlc/templates/construction/bolt-types/simple-construction-bolt.md`

The verified bolt type is produced by this intent and is not available to its own bolts (design 9.4).

## Stages

- [x] **1. plan**: Complete → implementation-plan.md
- [x] **2. implement**: Complete → source + implementation-walkthrough.md
- [x] **3. test**: Complete → tests + test-walkthrough.md

## Expected Outputs

- Changed `.claude/agents/aidlc-functional-verifier.md`, `.claude/agents/aidlc-finding-refuter.md`,
  `.claude/skills/aidlc-findings-format/**`
- Corpus changes under `memory-bank/verification-calibration/corpus/`, `debatable` label support in `tools/lib/`
- `memory-bank/verification-calibration/results/<date>/` and `reports/<date>-calibration.md`
- Calibration section of `docs/en/verification/roles.md` and `docs/ru/verification/roles.md`
- Acceptance checks `memory-bank/bolts/verifier-agents-tuning/checks/`

## Dependencies

### Requires
- verifier-agents-calibration
- verification-gates-review-fixes

### Enables
- none

## Work Branch

`feature/add-verefication-agents--construction--verifier-agents-tuning--verification-agents` (worktree created from `feature/add-verefication-agents`, CLAUDE.md §3).

## Success Criteria

- [x] All stories implemented
- [x] All acceptance criteria and edge cases of the stories covered
- [x] Tests passing (`npm run check` where code exists)
- [x] Only owned paths changed (plus coordinator-approved paths in the frontmatter)
- [x] Code reviewed: role assessment of the final review of the intent, round 1 is the input of this bolt (verifier and refuter roles run with a `sonnet` override); changes measured by calibration run 2 (report 2026-10-08), no second review round

## Notes

- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments, docs or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
