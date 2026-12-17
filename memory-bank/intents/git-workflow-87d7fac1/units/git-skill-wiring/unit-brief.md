---
unit: git-skill-wiring
intent: git-workflow-87d7fac1
phase: inception
status: complete
unit_type: cli
default_bolt_type: tdd-verified-construction-bolt
created: 2026-10-09T11:50:00.000Z
updated: 2026-10-09T11:50:00.000Z
---

# Unit Brief: git-skill-wiring

## Purpose

Make the vendored AI-DLC flow call `aidlc-git` and use hashed symbolic ids only.

## Scope

### In Scope
- Patches of skills, templates, README and scripts through `aidlc-sync` (FR-3, FR-18)
- `CLAUDE.md` section 4 and `memory-bank.yaml` naming

### Out of Scope
- CLI behavior (git-cli)
- Guard rules (git-guards)

---

## Assigned Requirements

- FR-3
- FR-18
- FR-21

---

## Domain Concepts

### Key Entities
| Entity | Description | Attributes |
|--------|-------------|------------|
| Patch | recorded `aidlc-sync` patch | name, files |
| WiringPoint | skill step calling the CLI | skill, step, command |

### Key Operations
| Operation | Description | Inputs | Outputs |
|-----------|-------------|--------|---------|
| patch record | capture vendored changes | materialized files | patch |
| verify | check pristine + patches | - | pass / fail |

---

## Technical Constraints

- `CLAUDE.md` in full: bilingual comments (EN then RU), no agent mentions in visible artifacts.
- argv-only subprocesses; tests on temporary repositories with a bare local remote; Orca behind a fake.
- Destructive git operations only after `git merge-base --is-ancestor`.

---

## Bolts

- git-skill-wiring-ordinal-cleanup-87d7fac1
- git-skill-wiring-skills-87d7fac1

---

## Story Summary

- **Total Stories**: 7
- **Must Have**: 7
- **Should Have**: 0
- **Could Have**: 0

### Stories

- [ ] **replace-ordinal-examples**: no ordinal id example in the materialized flow - Must - Planned
- [ ] **reject-numeric-ids-in-scripts**: `bolt-complete.cjs` and `artifact-validator.cjs` to reject numeric ids - Must - Planned
- [ ] **hashed-id-rules-in-project-docs**: `CLAUDE.md` section 4, `memory-bank.yaml` naming and the id instructions of skills to describe R10 - Must - Planned
- [ ] **wire-inception-skills**: fixed `aidlc-git` calls in inception skills - Must - Planned
- [ ] **wire-construction-skills**: fixed `aidlc-git` calls in construction skills and `bolt-complete.cjs` - Must - Planned
- [ ] **wire-operations-and-master-skills**: fixed `aidlc-git` calls in operations and master skills - Must - Planned
- [ ] **wire-project-init-commit-rules**: `master/project-init` to ask for the commit rules and call `aidlc-git config init` - Must - Planned
