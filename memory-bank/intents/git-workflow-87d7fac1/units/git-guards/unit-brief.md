---
unit: git-guards
intent: git-workflow-87d7fac1
phase: inception
status: complete
unit_type: cli
default_bolt_type: tdd-verified-construction-bolt
created: 2026-10-09T11:50:00.000Z
updated: 2026-10-09T11:50:00.000Z
---

# Unit Brief: git-guards

## Purpose

Enforce the git rules for agent sessions and developers.

## Scope

### In Scope
- Git rules in `aidlc-hook pre-tool-use` (FR-16)
- Tracked repository hooks and their explicit installation (FR-17)

### Out of Scope
- Rule definitions themselves (naming pattern and message validator live in git-cli)

---

## Assigned Requirements

- FR-16
- FR-17

---

## Domain Concepts

### Key Entities
| Entity | Description | Attributes |
|--------|-------------|------------|
| GitRule | one guard rule | id, matcher, message |
| HookInvocation | repository hook call | name, args, stdin |

### Key Operations
| Operation | Description | Inputs | Outputs |
|-----------|-------------|--------|---------|
| pre-tool-use | check a Bash command | hook JSON | allow / deny |
| git-hook | check a commit or push | hook name, args, stdin | exit 0 / non-zero |
| hooks install / uninstall / status | manage core.hooksPath | - | setting |

---

## Technical Constraints

- `CLAUDE.md` in full: bilingual comments (EN then RU), no agent mentions in visible artifacts.
- argv-only subprocesses; tests on temporary repositories with a bare local remote; Orca behind a fake.
- Destructive git operations only after `git merge-base --is-ancestor`.

---

## Bolts

- git-guards-bash-rules-87d7fac1
- git-guards-repo-hooks-87d7fac1

---

## Story Summary

- **Total Stories**: 7
- **Must Have**: 7
- **Should Have**: 0
- **Could Have**: 0

### Stories

- [ ] **protected-branch-guard**: the Bash guard to block writes to `main` and `dev` - Must - Planned
- [ ] **branch-name-and-force-push-guard**: the Bash guard to block non-conforming branch names and force pushes - Must - Planned
- [ ] **commit-message-guard**: the Bash guard to check inline commit messages - Must - Planned
- [ ] **human-only-publish-guard**: `aidlc-git publish`, raw `git push` and `gh pr create` to be human-only - Must - Planned
- [ ] **repository-git-hooks**: tracked `commit-msg`, `pre-commit` and `pre-push` hooks - Must - Planned
- [ ] **install-git-hooks**: `aidlc-git hooks install|uninstall|status` - Must - Planned
- [ ] **commit-message-cleanup-modes**: commit messages validated after the cleanup git applies in the calling context - Must - Planned
