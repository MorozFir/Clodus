---
id: local-settings-pre-commit
unit: model-config
intent: model-selection
status: complete
priority: must
created: 2026-10-14T15:48:16.000Z
assigned_bolt: model-config-local-precommit
implemented: true
---

# Story: local-settings-pre-commit

## User Story

**As a** developer
**I want** a commit that stages the personal settings file to be refused by the repository pre-commit hook
**So that** the file stays out of git whatever command put it into the index

Requirement: FR-5 (follow-up of the 16 staging routes deferred by bolt `model-config-schema`)

## Acceptance Criteria

- [ ] **Given** the repository git hooks are installed and `memory-bank/model-selection.local.yaml` is staged (added, modified or renamed to that path), **When** `git commit` runs, **Then** the pre-commit hook refuses the commit with a message naming the file and how to unstage it (`git restore --staged <path>`)
- [ ] **Given** the file is staged in a linked work tree or under a different letter case on a case-insensitive work tree, **When** `git commit` runs there, **Then** the commit is refused the same way
- [ ] **Given** the file is staged for deletion only, **When** `git commit` runs, **Then** the commit is allowed (removing an accidentally committed file must stay possible)
- [ ] **Given** no staged path matches, **When** `git commit` runs, **Then** the existing pre-commit rules decide as before
- [ ] **Given** `git diff --cached` cannot be read, **When** the hook runs, **Then** the commit is refused (fail-closed)

## Technical Notes

- `src/hook/git-hook.ts` `preCommit`: read staged paths with `git diff --cached --name-only -z --diff-filter=d` (argument array); compare against the configured personal file path.
- The rule id is `local-settings`; it runs before the protected-branch rule so the message names the file.

## Dependencies

### Requires
- local-settings-commit-guard

### Enables
- None
