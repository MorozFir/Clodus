---
id: git-model-guide
unit: methodology-docs
intent: parallelisation-44ef99e2
status: complete
priority: must
created: 2026-10-19T18:15:00.000Z
assigned_bolt: methodology-docs-git-guide-44ef99e2
implemented: true
---

# Story: git-model-guide

## User Story

**As a** developer who works on an intent or migrates an old one
**I want** the git pages (en, ru) to describe the topic branch of the coordinator terminal, the target branch,
`bolt/<bolt-id>` branches, single-merge integration, the sync policy and the migration
**So that** I can work and migrate without stage branches and without reading the code

## Acceptance Criteria

- [ ] **Given** `docs/en`, `docs/ru`, `README.md` and `README.ru.md`, **When**
  `grep -rnE "topic start|stage start|--inception--|--construction--|--operations--|inception branch|operations branch|stage branch|integrated_commit"`
  runs over them excluding `docs/{en,ru}/git/migration.md`, **Then** it prints nothing
- [ ] **Given** `docs/{en,ru}/git/workflow.md`, **When** a reviewer reads it, **Then** section 3.2 lists the branch forms
  `<type>/<name>`, `bolt/<bolt-id>`, `release/<semver>`, `hotfix/<name>`, and section 6 describes: `aidlc-git intent
  start` on the current branch and on a protected branch; the target branch (`target_branch`, intent override, refusal
  when equal to the topic); inception and operations commits on the topic branch; `bolt_branches: when-isolated | always`
  and the session bolt on the topic branch; integration by one `--no-ff` merge commit with trailer `Bolt: <bolt-id>` and
  no record commit; integration state derived from ancestry and trailer; the mermaid diagram without stage branches
- [ ] **Given** the sync policy, **When** `workflow.md` and `docs/{en,ru}/verification/loop.md` section 7.4 are read,
  **Then** they state that `aidlc-git sync` merges the target into the topic only while no bolt of the intent is in a
  verify loop and is refused otherwise with the reason, that bolt branches never receive topic or target merges, and give
  the step list for resolving an integration conflict on the topic branch after the bolt is complete
- [ ] **Given** `docs/{en,ru}/git/cli.md`, **When** its command table is compared with `aidlc-git --help`, **Then** the
  sets of command names are equal (`intent start`, `sync`, `migrate` present; `topic start`, `stage start` absent), and
  each command section lists the options and exit codes printed by the command's help
- [ ] **Given** `docs/{en,ru}/git/configuration.md` and `docs/{en,ru}/git/hooks.md`, **When** they are read, **Then** the
  key table has `target_branch` and `bolt_branches` with type, default and effect equal to the loader, the example
  equals `memory-bank/git.yaml`, and the guard messages table (`hooks.md:103-104`) names `intent start` and `bolt start`
  as the commands that create valid branches
- [ ] **Given** the new page `docs/{en,ru}/git/migration.md`, **When** a reviewer reads it, **Then** it describes
  `aidlc-git migrate --dry-run` and `aidlc-git migrate`, the changes made to the `git:` blocks of intents and bolts and to
  intents without a block, the derivation of integration of historical bolts from their "integrate bolt" merges,
  idempotence (a second run reports no change), the check with `aidlc-git status`, and the rollback by reverting the
  migration commit
- [ ] **Given** `docs/{en,ru}/aidlc/methodology.md` section 11 (`:281-314`, example `:332`) and the "Git workflow" section
  of `README.md` (`:133-154`) and `README.ru.md`, **When** they are read, **Then** the branch table, the shell example
  and the diagram use `aidlc-git intent start` and `bolt/<bolt-id>`, and the pages link `migration.md`
- [ ] **Given** each en/ru pair changed or created by this story, **When** headings, tables and code blocks are counted,
  **Then** the sequence of heading levels, table row counts and code block counts are equal, and the pages contain no
  match of the agent-mention check of parallel-execution-guide (CLAUDE.md section 1)

## Technical Notes

- `docs/{en,ru}/git/workflow.md:67-88` (3.2), `:124-143` (5, recorded state), `:144-303` (6.1-6.6).
- `docs/{en,ru}/git/cli.md:51-72` (command table), `:108-136` (3.3 `topic start`, 3.4 `stage start`), `:172-222`
  (`integrate`, `status`, `intent finish`).
- `docs/{en,ru}/git/configuration.md:28-45` (keys), `:66-93` (example).
- `docs/{en,ru}/git/hooks.md:103-104`.
- `docs/{en,ru}/verification/loop.md:322-375` (7.4 re-lock after merging the base branch).
- `docs/{en,ru}/aidlc/methodology.md:281-314`, `:328-358`; `README.md:133-154`, `README.ru.md` same section.
- Command names, options, exit codes and the `git:` block schema are taken from the implemented `aidlc-git`.

## Dependencies

### Requires
- inception-operations-git-skills, project-rules-update
- git-model/intent-start-on-current-branch, configurable-target-branch, remove-stage-branches, short-bolt-branches,
  session-bolt-on-topic, single-merge-integration, integration-state-from-git, upstream-sync-policy,
  integration-conflict-on-topic, git-block-migration, legacy-path-removal

### Enables
- memory-practice-pointers

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Migration page must show old branch forms | Allowed only in `migration.md`, in a section that names them as legacy input |
| `bolt_integration: pr` kept by the loader | Page describes it next to `local-merge`; removed key is not described |
| Upstream re-lock procedure (`lock --upstream`) still needed for a running bolt | `loop.md` 7.4 keeps it as the procedure for a bolt started before the policy, linked from the sync section |
| Release and hotfix flows | Described unchanged apart from the target setting |

## Out of Scope

- Execution and human interface pages (parallel-execution-guide)
- Skills and CLAUDE.md (other stories of this unit)
- Code of `aidlc-git`
