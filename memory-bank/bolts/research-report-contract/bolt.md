---
id: research-report-contract
unit: research-report
intent: researcher-agent
type: tdd-verified-construction-bolt
status: complete
stories:
  - report-schema-and-validation
  - citation-verification
  - report-persistence
created: 2026-10-09T12:40:00.000Z
started: 2026-10-10T18:00:00.000Z
completed: "2026-10-15T20:25:16Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-11T15:00:00.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-10-11T17:00:00.000Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-10-11T22:00:00.000Z
    artifact: vc-03-implementation-notes.md
requires_bolts:
  - research-gateway-routing
enables_bolts:
  - researcher-agent-definition
requires_units:
  - clodus-skeleton
blocks: false
complexity:
  avg_complexity: 2
  avg_uncertainty: 1
  max_dependencies: 1
  testing_scope: 2
executor: sonnet
work_branch: feature/researcher-agent--construction--research-report-contract--researcher-agent
owned_paths:
  - internal/research/report/**
  - internal/research/schema/report.schema.json
  - internal/research/schema/schema.go
  - internal/research/tools/report_*.go
  - internal/research/tools/tools.go
  - internal/research/tools/commands.go
  - internal/research/tools/tools_test.go
  - internal/research/tools/commands_test.go
  - internal/research/module_test.go
verification:
  profile: go
  stub_files:
    - internal/research/report/types.go
    - internal/research/report/validate.go
    - internal/research/report/markdown.go
    - internal/research/report/verify.go
    - internal/research/report/source.go
    - internal/research/report/persist.go
    - internal/research/schema/schema.go
    - internal/research/tools/report_service.go
    - internal/research/tools/report_tools.go
    - internal/research/tools/report_commands.go
    - internal/research/tools/tools.go
    - internal/research/tools/commands.go
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

# Bolt: research-report-contract

## Overview

Report schema, validation, citation verification and persistence.

## Objective

Deliver the stories below; touch only the owned paths listed in the frontmatter. Executor profile: `sonnet` (code and tests written by Sonnet workers; plan, review, triage and merge in the coordinating session).

## Stories Included

- **report-schema-and-validation**: a schema-defined report and a validator (Must)
- **citation-verification**: every external citation checked against the session fetch log and every internal citation against the file (Must)
- **report-persistence**: a verified report saved to `memory-bank/research/<slug>.md` on request (Must)

## Bolt Type

**Type**: tdd-verified-construction-bolt
**Definition**: `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md`

## Stages

- [ ] **1. plan (CP-A) → vc-01-plan.md**
- [ ] **2. test (CP-B) → tests, vc-02-test-plan.md, test lock**
- [ ] **3. implement → source, vc-03-implementation-notes.md**
- [ ] **4. verify → verification rounds, review-findings.md**
- [ ] **5. report (CP-C) → vc-04-verification-report.md**

## Dependencies

### Requires
- research-gateway-routing

### Enables
- researcher-agent-definition

## Work Branch

`feature/researcher-agent--construction--research-report-contract--researcher-agent` (worktree created from `feature/researcher-agent`, CLAUDE.md §3).

## Success Criteria

- [ ] All stories implemented
- [ ] All acceptance criteria and edge cases of the stories covered
- [ ] Tests passing
- [ ] Only owned paths changed

## Notes

- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
