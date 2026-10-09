---
intent: git-workflow-87d7fac1
phase: inception
status: units-decomposed
updated: 2026-10-09T12:00:00Z
---

# git-workflow-87d7fac1 - Unit Decomposition

## Units Overview

This intent decomposes into 4 units. Each FR is assigned to exactly one unit. Owned paths per bolt are listed in the
bolt frontmatter (`owned_paths`) so that bolts without a dependency path between them can run in parallel worktrees.

### Unit 1: git-cli

**Description**: `aidlc-git` binary: configuration, ids, branch naming, worktree providers, topic/stage/bolt start,
recorded state (including the `aidlc-gate init` base commit), stage commits, integration, message templates, intent
finish gate, MR/PR preparation and publish, release and hotfix, status.

**Assigned Requirements**: FR-1, FR-2, FR-4, FR-5, FR-6, FR-7, FR-8, FR-9, FR-10, FR-11, FR-12, FR-13, FR-14, FR-15,
FR-19

**Deliverables**: `integrations/specsmd/src/git/**`, `integrations/specsmd/src/bin/aidlc-git.ts`,
`integrations/specsmd/bin/aidlc-git`, `integrations/specsmd/src/schema/git-config.schema.json`, `memory-bank/git.yaml`,
`bin` entry in `integrations/specsmd/package.json`, base-commit change in
`integrations/specsmd/src/gate/loop/commands-lifecycle.ts`

**Dependencies**: Depends on: none. Depended by: git-guards, git-skill-wiring, git-workflow-docs.

**Estimated Complexity**: L

**Default bolt type**: tdd-verified-construction-bolt

### Unit 2: git-guards

**Description**: Git rules in the `aidlc-hook pre-tool-use` Bash guard and tracked repository hooks `commit-msg`,
`pre-commit`, `pre-push` with explicit installation.

**Assigned Requirements**: FR-16, FR-17

**Deliverables**: `integrations/specsmd/src/hook/git-rules.ts` and its use in `bash-rules.ts`,
`integrations/specsmd/githooks/**`, `aidlc-hook git-hook <name>` entrypoint, `aidlc-git hooks install|uninstall`

**Dependencies**: Depends on: git-cli (naming pattern, configuration, message rules). Depended by: git-workflow-docs.

**Estimated Complexity**: M

**Default bolt type**: tdd-verified-construction-bolt

### Unit 3: git-skill-wiring

**Description**: Patches of the vendored AI-DLC flow through `aidlc-sync`: removal of ordinal leftovers, numeric id
rejection in scripts, hashed id rules in `CLAUDE.md` section 4 and `memory-bank.yaml`, fixed `aidlc-git` calls in
inception, construction, operations and master skills and in `bolt-complete.cjs`.

**Assigned Requirements**: FR-3, FR-18

**Deliverables**: `vendor/specsmd/patches/*.patch` (new patches), materialized `.specsmd/aidlc/**`, `CLAUDE.md`
section 4, tests over the materialized files

**Dependencies**: Depends on: git-cli (command surface). Depended by: git-workflow-docs.

**Estimated Complexity**: M

**Default bolt type**: tdd-verified-construction-bolt

### Unit 4: git-workflow-docs

**Description**: Bilingual documentation of the git workflow, the `aidlc-git` commands, configuration, id format,
hooks installation, Orca behavior and conflict handling; README updates.

**Assigned Requirements**: FR-20

**Deliverables**: `docs/en/git/*.md`, `docs/ru/git/*.md` (mirrored names), `README.md`, `README.ru.md`

**Dependencies**: Depends on: git-cli, git-guards, git-skill-wiring.

**Estimated Complexity**: S

**Default bolt type**: simple-construction-bolt

## Requirement-to-Unit Mapping

- **FR-1** Id formats and generation → `git-cli`
- **FR-2** Id uniqueness check → `git-cli`
- **FR-3** Removal of ordinal leftovers → `git-skill-wiring`
- **FR-4** Branch naming → `git-cli`
- **FR-5** Worktree providers → `git-cli`
- **FR-6** Topic start → `git-cli`
- **FR-7** Stage start and bolt start → `git-cli`
- **FR-8** Stage commit → `git-cli`
- **FR-9** Integrate → `git-cli`
- **FR-10** Intent finish gate → `git-cli`
- **FR-11** Publish with confirmation → `git-cli`
- **FR-12** Release and hotfix → `git-cli`
- **FR-13** Status → `git-cli`
- **FR-14** Recorded state → `git-cli`
- **FR-15** Message templates → `git-cli`
- **FR-16** Bash guard rules → `git-guards`
- **FR-17** Repository git hooks → `git-guards`
- **FR-18** Skill wiring → `git-skill-wiring`
- **FR-19** Configuration → `git-cli`
- **FR-20** Documentation → `git-workflow-docs`

## Unit Dependency Graph

```text
git-cli ──► git-guards ──────────┐
   │                             ▼
   └──────► git-skill-wiring ──► git-workflow-docs
```

## Execution Order

Order is expressed through `requires_bolts` of the bolts (see the bolt plan in `inception-log.md`).
`git-skill-wiring-ordinal-cleanup-87d7fac1` has no dependency and can run in parallel with `git-cli`.
