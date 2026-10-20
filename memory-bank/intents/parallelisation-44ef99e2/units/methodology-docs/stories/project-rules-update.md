---
id: project-rules-update
unit: methodology-docs
intent: parallelisation-44ef99e2
status: complete
priority: must
created: 2026-10-19T18:15:00.000Z
assigned_bolt: methodology-docs-rules-44ef99e2
implemented: true
---

# Story: project-rules-update

## User Story

**As a** developer and as the coordinator session that follows the project rules
**I want** CLAUDE.md sections 3-4 and `memory-bank/git.yaml` to describe the topic branch of the coordinator terminal,
the configurable target, `bolt/<bolt-id>` branches and single-merge integration
**So that** the written rules and the behavior of `aidlc-git` are the same and the approved deviation of this intent
from section 3 ends

## Acceptance Criteria

- [ ] **Given** CLAUDE.md section 3, **When** a reviewer reads it, **Then** it defines the topic branch as the branch
  checked out in the coordinator terminal and adopted by `aidlc-git intent start`, states that on a protected branch the
  tool creates `<type>/<name>` (`<type>` in `feature | fix | hotfix | release`), and contains no `<stage>` segment, no
  `--` separator rule and no example with `--inception--`, `--construction--` or `--operations--`
- [ ] **Given** section 3, **When** the bolt branch rule is read, **Then** it states that a bolt gets `bolt/<bolt-id>` in
  its own worktree only when isolated (`bolt_branches: when-isolated`, default; `always` gives every bolt a branch) and
  that a sequential session bolt runs on the topic branch
- [ ] **Given** section 3, **When** the flow is read, **Then** it reads `bolt/<bolt-id>` -> topic branch (one `--no-ff`
  merge commit with trailer `Bolt: <bolt-id>`, no record commit) -> target branch through MR/PR, where the target is
  `target_branch` of `memory-bank/git.yaml` (default `dev`) or the intent override, never equal to the topic branch;
  the sync rule (target into topic only while no bolt is in a verify loop, bolt branches never receive merges) and the
  unchanged rules for `main`, `dev`, `release/*`, `hotfix/*` and human-only push are present
- [ ] **Given** CLAUDE.md section 4 (`:57`, "In a branch name the hash appears once, at the end, as part of the intent
  id"), **When** it is updated, **Then** it states that the hash appears in a branch name only as part of the bolt id in
  `bolt/<bolt-id>` and that topic branch names carry no hash; the id rules and `aidlc-git id check` calls stay unchanged
- [ ] **Given** `memory-bank/git.yaml`, **When** it is read, **Then** it has `target_branch: dev` and
  `bolt_branches: when-isolated` with EN/RU comment lines in the style of the file, no key the loader of
  `git-model/configurable-target-branch` rejects, and `aidlc-git status` run against it does not exit with code 7
- [ ] **Given** every branch form and example in sections 3-4, **When** each is checked against the branch name rules of
  `git-model/short-bolt-branches`, **Then** each form is accepted by the guard and by the command that creates it
  (`intent start`, `bolt start`, `release start`, `hotfix start`), and every `aidlc-git` command named in the sections
  exists in `aidlc-git --help`
- [ ] **Given** the changed CLAUDE.md, **When** sections 1, 2 and 5-7 are compared with the version before the change,
  **Then** they are unchanged

## Technical Notes

- CLAUDE.md `:30-48` (section 3), `:57` (section 4).
- `memory-bank/git.yaml:11-14` (`base_branch`, `protected_branches`); whether `base_branch` is kept next to
  `target_branch` or renamed follows the loader of `git-model/configurable-target-branch`.
- `name_max_length: 120` stays unless the git-model unit changes its default; the value is checked against the new form.
- `memory-bank/intents/parallelisation-44ef99e2/requirements.md` "Technical Constraints" records the deviation that this
  story closes.

## Dependencies

### Requires
- git-model/intent-start-on-current-branch, configurable-target-branch, short-bolt-branches, session-bolt-on-topic,
  single-merge-integration, upstream-sync-policy

### Enables
- git-model-guide

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Hotfix intent | Rule shows target `main` set per intent; `hotfix/*` reaches `main` and `dev` as before |
| Intent started from another feature branch as target | Rule allows any non-topic target |
| `bolt_branches: always` | Rule states that every bolt, also a session bolt, gets `bolt/<bolt-id>` |
| Legacy ids without a hash (`verification-agents`) | Section 4 keeps them valid |

## Out of Scope

- Sections 1, 2, 5, 6, 7 of CLAUDE.md
- `aidlc-git` loader and guard code
- User documentation (git-model-guide)
