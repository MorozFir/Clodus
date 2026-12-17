---
unit: git-model
intent: parallelisation-44ef99e2
phase: inception
status: complete
unit_type: cli
default_bolt_type: tdd-verified-construction-bolt
created: 2026-10-19T18:10:00.000Z
updated: 2026-10-19T18:10:00.000Z
---

# Unit Brief: git-model

## Purpose

Reduce the git footprint of an intent to the developer's topic branch plus one short branch per isolated bolt, with
one merge commit per integration and integration state derived from git.

## Scope

### In Scope
- `aidlc-git intent start`: adopt the branch checked out in the coordinator terminal as topic branch; on a protected
  branch create `<type>/<name>`; record topic and target in the `git:` block
- Target branch: project default `target_branch` (default `dev`) in `memory-bank/git.yaml`, intent override; refusal
  when target equals topic; used by `intent finish` and MR preparation
- Removal of stage branches: `stage start`, stage integration, `inception_*`/`operations_*` fields; inception and
  operations commits on the topic branch
- Bolt branches `bolt/<bolt-id>` when isolated; `bolt_branches: when-isolated | always`; a session bolt with
  `when-isolated` runs on the topic branch with `base_commit` = topic HEAD at start; branch name rules and the hook
  guard classifier accept the new form
- Integration: one `--no-ff` merge commit with trailer `Bolt: <bolt-id>`; no record commit; `integrated` state,
  dependency check of `bolt start`, `status`, `intent finish` derived from ancestry and trailers; no branch-name parsing
- `aidlc-git sync`: merge target into topic refused while a bolt is in a verify loop; integration conflicts resolved on
  the topic branch after the bolt is complete
- Migration command (dry run, idempotent) for `git:` blocks of intents and bolts and legacy intents; integration of
  historical bolts from "integrate bolt" merges; removal of the legacy code path

### Out of Scope
- Push and MR publication (human, unchanged), release/hotfix flow beyond the target setting, skill text

## Assigned Requirements

| FR | Requirement | Priority |
|----|-------------|----------|
| FR-10 | Topic branch and configurable target | Must |
| FR-11 | No stage branches | Must |
| FR-12 | Bolt branches only where needed, short names | Must |
| FR-13 | One merge commit per integration, no record commits | Must |
| FR-14 | Upstream sync policy | Must |
| FR-15 | Migration of existing intents | Must |

## Domain Concepts

### Key Entities
| Entity | Description | Attributes |
|--------|-------------|------------|
| IntentGit | `git:` block of `requirements.md` (new schema) | schema, topic_branch, target_branch, topic_worktree |
| BoltGit | `git:` block of `bolt.md` (new schema) | branch (topic branch name for a session bolt), worktree, provider, base_commit |
| IntegrationMerge | merge commit of a bolt | commit, trailer `Bolt`, parents |

### Key Operations
| Operation | Description | Inputs | Outputs |
|-----------|-------------|--------|---------|
| `intent start` | adopt or create topic | `--intent`, `--type/--name` when on protected branch, `--target` | IntentGit |
| `bolt start` | branch `bolt/<id>` or topic | bolt id, `--isolated` | BoltGit |
| `integrate --bolt` | one merge commit | bolt id | merge commit |
| `sync` | target -> topic | intent | merge commit or refusal |
| `migrate` | schema migration | `--dry-run` | changed files |

## Story Summary

| Metric | Count |
|--------|-------|
| Total Stories | 11 |
| Must Have | 11 |

### Stories

| Story ID | Title | Priority | Status |
|----------|-------|----------|--------|
| intent-start-on-current-branch | Intent start on the developer's branch | Must | Planned |
| configurable-target-branch | Configurable target branch | Must | Planned |
| remove-stage-branches | No stage branches | Must | Planned |
| short-bolt-branches | Short bolt branches and guard rules | Must | Planned |
| session-bolt-on-topic | Session bolt on the topic branch | Must | Planned |
| single-merge-integration | One merge commit per integration | Must | Planned |
| integration-state-from-git | Integration state derived from git | Must | Planned |
| upstream-sync-policy | Upstream sync policy | Must | Planned |
| integration-conflict-on-topic | Integration conflicts resolved on the topic branch | Must | Planned |
| git-block-migration | Migration of git blocks | Must | Planned |
| legacy-path-removal | Removal of the legacy path | Must | Planned |

## Dependencies

### Depended By
| Unit | Reason |
|------|--------|
| methodology-docs | rules, skills and docs describe the new model |
| bolt-execution | scheduler calls `bolt start`/`integrate` (contract unchanged in shape) |

## Constraints

- Gate constraints: stable `base_commit` per verified bolt, no upstream merge into a bolt during its verify loop,
  integration by merge (no squash, no rebase).
- Construction of this intent itself uses the current `aidlc-git`; the migration runs after `git-model-integration`.
- `git-workflow-87d7fac1` rule R1: ids are the source of truth, branch names are never parsed into ids.

## Success Criteria

- [ ] Intent from inception to finish creates no stage branch
- [ ] Concurrent bolts get `bolt/<id>`; sequential session bolts no branch
- [ ] Exactly one commit per integration
- [ ] `status` consistent for all historical bolts after migration

## Bolt Suggestions

| Bolt | Type | Stories |
|------|------|---------|
| git-model-branches-44ef99e2 | tdd-verified-construction-bolt | intent-start-on-current-branch, configurable-target-branch, remove-stage-branches, short-bolt-branches, session-bolt-on-topic |
| git-model-integration-44ef99e2 | tdd-verified-construction-bolt | single-merge-integration, integration-state-from-git, upstream-sync-policy, integration-conflict-on-topic |
| git-model-migration-44ef99e2 | tdd-verified-construction-bolt | git-block-migration, legacy-path-removal |
