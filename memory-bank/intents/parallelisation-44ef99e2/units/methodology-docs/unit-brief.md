---
unit: methodology-docs
intent: parallelisation-44ef99e2
phase: inception
status: complete
unit_type: documentation
default_bolt_type: simple-construction-bolt
created: 2026-10-19T18:10:00.000Z
updated: 2026-10-19T18:10:00.000Z
---

# Unit Brief: methodology-docs

## Purpose

Make the skills, agents, bolt types, project rules and documentation describe and drive the new execution and git
model, so that the practice no longer lives in personal memory files.

## Scope

### In Scope
- Construction agent and `bolt-start` skill: coordinator loop (`aidlc-run plan/next/start/finish`), backend rules,
  question routing (`aidlc-run inbox/answer`), autonomy handling; tdd-verified bolt type: roles under both backends
- Inception skills (`intent-create`, `requirements`, `units`, `story-create`, `bolt-plan`, `review`) and operations
  skills: commits on the topic branch, `intent start`, no stage branches; master `analyze-context`/`route-request`
- CLAUDE.md sections 3-4 and `memory-bank/git.yaml` (target branch, `bolt_branches`, new branch form)
- `docs/en` and `docs/ru`: parallel execution guide (backends, decision table, DAG loop, limits), human interface
  (routing, autonomy levels), git model and migration; README files if affected
- Personal memory files describing the old practice reduced to pointers to the docs and settings

### Out of Scope
- Code of the CLIs (other units)

## Assigned Requirements

| FR | Requirement | Priority |
|----|-------------|----------|
| FR-16 | Rules, skills and documentation | Must |

## Story Summary

| Metric | Count |
|--------|-------|
| Total Stories | 6 |
| Must Have | 5 |
| Should Have | 1 |

### Stories

| Story ID | Title | Priority | Status |
|----------|-------|----------|--------|
| coordinator-loop-skill | Coordinator loop in construction skills | Must | Planned |
| inception-operations-git-skills | Inception and operations skills on the topic branch | Must | Planned |
| project-rules-update | CLAUDE.md and git.yaml on the new model | Must | Planned |
| parallel-execution-guide | Parallel execution and human interface guide (en, ru) | Must | Planned |
| git-model-guide | Git model and migration guide (en, ru) | Must | Planned |
| memory-practice-pointers | Memory practice reduced to pointers | Should | Planned |
| fix-round-severity-policy | Low edge-case findings settled at CP-C, not in fix rounds | Must | Planned |
| tool-level-enforcement | Restrictions enforced in the tool, text guards best effort | Must | Planned |

## Dependencies

### Depends On
| Unit | Reason |
|------|--------|
| bolt-execution | commands and rules documented |
| human-interface | commands and rules documented |
| git-model | commands and rules documented |

## Constraints

- Bilingual documentation with identical content (CLAUDE.md section 5); no agent mentions outside agent locations
  (CLAUDE.md section 1).

## Success Criteria

- [ ] Skills drive the coordinator loop without memory-file knowledge
- [ ] CLAUDE.md matches tool behavior
- [ ] docs en/ru identical in content

## Bolt Suggestions

| Bolt | Type | Stories |
|------|------|---------|
| methodology-docs-rules-44ef99e2 | simple-construction-bolt | inception-operations-git-skills, project-rules-update |
| methodology-docs-git-guide-44ef99e2 | simple-construction-bolt | git-model-guide |
| methodology-docs-skills-44ef99e2 | simple-construction-bolt | coordinator-loop-skill, fix-round-severity-policy, tool-level-enforcement |
| methodology-docs-guide-44ef99e2 | simple-construction-bolt | parallel-execution-guide, memory-practice-pointers |
