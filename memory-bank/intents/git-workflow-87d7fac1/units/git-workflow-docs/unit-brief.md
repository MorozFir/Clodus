---
unit: git-workflow-docs
intent: git-workflow-87d7fac1
phase: inception
status: in-progress
unit_type: cli
default_bolt_type: simple-construction-bolt
created: 2026-10-09T11:50:00.000Z
updated: 2026-10-09T11:50:00.000Z
---

# Unit Brief: git-workflow-docs

## Purpose

Bilingual documentation of the git workflow.

## Scope

### In Scope
- `docs/en/git/`, `docs/ru/git/` mirrored guides
- README sections

### Out of Scope
- Code changes

---

## Assigned Requirements

- FR-20

---

## Domain Concepts

### Key Entities
| Entity | Description | Attributes |
|--------|-------------|------------|
| Guide | documentation page | language, name, sections |

### Key Operations
| Operation | Description | Inputs | Outputs |
|-----------|-------------|--------|---------|
| write | author guides | requirements, CLI help | docs |

---

## Technical Constraints

- `CLAUDE.md` in full: bilingual comments (EN then RU), no agent mentions in visible artifacts.
- argv-only subprocesses; tests on temporary repositories with a bare local remote; Orca behind a fake.
- Destructive git operations only after `git merge-base --is-ancestor`.

---

## Bolts

- git-workflow-docs-guides-87d7fac1

---

## Story Summary

- **Total Stories**: 5
- **Must Have**: 5
- **Should Have**: 0
- **Could Have**: 0

### Stories

- [ ] **git-workflow-guide**: a guide of the git lifecycle of an intent - Must - Planned
- [ ] **git-cli-reference**: a reference of every `aidlc-git` command and `git.yaml` key - Must - Planned
- [ ] **git-hooks-installation-guide**: a guide for the guard rules and repository hooks - Must - Planned
- [ ] **readme-git-workflow**: README sections for the git workflow and id format - Must - Planned
- [ ] **intent-finish-clean**: `aidlc-git intent finish` passes for this intent - Must - Planned
