---
id: instructions-docs-guide-3bf017c1
unit: instructions-docs
intent: autonomous-publish-3bf017c1
type: simple-construction-bolt
status: complete
stories:
  - bolt-plan-asks-verifiers
  - verifier-selection-docs
  - hardening-rules-docs
created: 2026-12-16T09:00:00.000Z
started: 2026-12-16T09:42:37.000Z
completed: "2026-12-16T09:50:02Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-12-16T09:43:00.000Z
    artifact: implementation-plan.md
  - name: implement
    completed: 2026-12-16T10:10:00.000Z
    artifact: implementation-walkthrough.md
  - name: test
    completed: 2026-12-16T10:25:00.000Z
    artifact: test-walkthrough.md
requires_bolts: []
enables_bolts: []
owned_paths:
  - .specsmd/aidlc/skills/inception/bolt-plan.md
  - .specsmd/aidlc/skills/inception/review.md
  - .specsmd/aidlc/agents/inception-agent.md
  - .specsmd/aidlc/agents/construction-agent.md
  - .specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md
  - third_party/specsmd/patches/**
  - third_party/specsmd/UPSTREAM.yaml
  - docs/en/**
  - docs/ru/**
  - README.md
  - README.ru.md
requires_units: []
blocks: false
complexity:
  avg_complexity: 1
  avg_uncertainty: 1
  max_dependencies: 1
  testing_scope: 1
models:
  complexity:
    level: low
    source: rubric
    score: 4
    risk: []
    rationale: score 4 (1+1+1+1) -> low
    override_reason: null
  pin: null
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/instructions-docs-guide-3bf017c1
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-instructions-docs-guide-3bf017c1
  base_commit: 12822777bd941eefefe54b8269982829a4f8092b
---

# Bolt: instructions-docs-guide-3bf017c1

## Objective

Agent instructions require the developer's verifier selection for every tdd-verified bolt at every autonomy level;
bilingual docs describe the selection and the guard hardening of bolt autonomous-guard-hardening-3bf017c1.

## Stories Included

- [ ] **bolt-plan-asks-verifiers**
- [ ] **verifier-selection-docs**
- [ ] **hardening-rules-docs**

## Expected Outputs

- Patch under `third_party/specsmd/patches/` for bolt-plan, review, inception and construction agents and the
  tdd-verified bolt type; `UPSTREAM.yaml` updated; patch applies cleanly.
- `docs/en/**` and `docs/ru/**` updated with identical content.
- Checks: diff, en/ru consistency, links.

## Dependencies

- Requires bolts: none
- Enables bolts: none
