---
intent: git-workflow-87d7fac1
phase: inception
status: complete
created: 2026-10-09T11:13:47Z
updated: 2026-10-09T12:12:04Z
git:
  topic_branch: feature/git-workflow
  base_branch: dev
  inception_branch: feature/git-workflow--inception--git-workflow-87d7fac1
  inception_integrated_commit: 86db0b4c77e11c8a3e3212b826962780fb016a06
  operations_branch: null
---

# Requirements: git-workflow-87d7fac1

## Intent Overview

Every git operation of the AI-DLC lifecycle runs through one deterministic CLI (`aidlc-git`) called from fixed
points of the skills, stays within the rules of `CLAUDE.md` (sections 1-4), and is enforced by a hook, not only by
prose.

**Type**: Enhancement (brown-field; extends the vendored AI-DLC flow and `integrations/specsmd/`).

The source request (section "Source Request") is the authoritative input; the requirements below refine it with the
answers of Checkpoint 1.

## Checkpoint 1 Answers (2026-10-09)

| # | Question | Answer |
|---|----------|--------|
| A1 | Orca ignores the requested branch name (prefixes the account, replaces `/` and `--` with `-`) | After an Orca create the CLI renames the branch to the R2 name, only when the branch has no own commits and its head equals the expected base; the actual worktree path is recorded as returned. The "`/` → `-`" directory rule applies to the git provider only |
| A2 | Owner of `base_commit` for `tdd-verified-construction-bolt` | `bolt start` records `git.base_commit` (topic tip at branch creation) in `bolt.md`; `aidlc-gate init` uses it as the loop base and refuses when `HEAD` does not descend from it or the current branch differs from `git.branch`; without a `git:` block (legacy bolts) `init` keeps `HEAD` |
| A3 | Up-to-date base and protection of `main` / `dev` | `topic start` fetches and branches from `<remote>/<base>` without touching the local base branch; on `main` / `dev` only fast-forward to the remote branch is allowed (`git pull --ff-only`, `git merge --ff-only <remote>/<branch>`) |
| A4 | Branch name length limit | Default 120 characters, configurable; longer names are rejected with the ids to shorten |
| A5 | Confirmation of push and MR/PR | `aidlc-git pr prepare` writes title and body to a file; `aidlc-git publish --confirm` pushes and runs `pr_tool`; `publish`, raw `git push` and `gh pr create` are human-only in the Bash guard |
| A6 | Versions for release, hotfix and tags | SemVer tags `v<major>.<minor>.<patch>`; the version is passed explicitly (`--version 1.2.0`); `package.json` versions are not changed |
| A7 | Conventional Commits types | `feat fix docs style refactor perf test build ci chore revert merge`, default of `commit.types` in `git.yaml` (FR-21) |
| A8 | Agent-mention patterns | `commit.forbidden_patterns` in `git.yaml` (FR-21). Built-in default (in code): attribution signatures only, `Co-[Aa]uthored-[Bb]y:` and `[Gg]enerated (with|by)`, so signatures are forbidden by default without product names in source code (`CLAUDE.md` section 1). Product-name patterns (`\bClaude\b`, `\bAnthropic\b`, `\bLLM\b`, `\bChatGPT\b`, `\bCopilot\b`) are set only in this project's `memory-bank/git.yaml` (by `config init` from project-init); no generic "agent"; allowed paths from `CLAUDE.md` section 1 |
| A9 | Where `integrate` runs, worktree removal | `topic start` also creates the topic worktree; `integrate` runs in it; a worktree is removed by the provider that created it (`git.provider` in the artifact) after an `--is-ancestor` check |
| A10 | Installation of repository git hooks | `aidlc-git hooks install` sets `core.hooksPath` to the tracked `integrations/specsmd/githooks/`; `hooks uninstall` removes it; the hooks call `aidlc-hook`, so rules live in one place |
| A11 | Existing intent `verification-agents` | No backfill of `git:` blocks; `status` and `analyze-context` report such artifacts as legacy without git state |
| A12 | Units and ids | Units without an intent prefix; ids per R10; in a branch name the hash appears once, at the end, as part of the intent id (the bolt segment is the bolt id without the hash) |

## Business Goals

| Goal | Success Metric | Priority |
|------|----------------|----------|
| Uniform git history of the lifecycle | Every stage commit, completion commit and integration merge of a new intent is produced by `aidlc-git` and matches its template (checked by the `commit-msg` hook) | Must |
| Protected long-lived branches | Commit, non-fast-forward merge, rebase, reset and push on `main` / `dev` are refused by the Bash guard and by the repository hooks in tests | Must |
| Traceable work location | For every intent and bolt created after this intent, branch and worktree are readable from frontmatter and reported by `aidlc-git status` | Must |
| Collision-free ids | Ids of intents and bolts created independently in different branches never collide by construction (R10) | Must |
| No ordinal ids in the flow | No ordinal id example or numeric id handling remains in `.specsmd/aidlc/` (checked by a test over the materialized files) | Must |

---

## Functional Requirements

### FR-1: Id formats and generation
- **Description**: The CLI generates and validates ids per R10. `aidlc-git id new --kind intent --slug <slug>` returns
  `<slug>-<hash>` with 8 lowercase hex characters from 4 cryptographically random bytes.
  `aidlc-git id new --kind bolt --intent <intent-id> --unit <unit-slug> --slug <bolt-slug>` returns
  `<unit-slug>-<bolt-slug>-<intent-hash>`, the hash read from the intent artifacts. Units and stories are plain
  kebab-case slugs.
- **Acceptance Criteria**:
  - Slugs match `^[a-z0-9]+(-[a-z0-9]+)*$`; an intent id matches `^<slug>-[0-9a-f]{8}$`.
  - A slug that starts with digits followed by `-` (ordinal form such as `001-x`) is rejected.
  - Two calls of `id new --kind intent` with the same slug return different ids.
  - A bolt id ends with the hash of its intent; the hash is read from `memory-bank/intents/<intent-id>/`, never from a
    branch name.
  - Legacy ids of `verification-agents` are accepted by readers and reported as legacy; no command generates them.
- **Priority**: Must

### FR-2: Id uniqueness check
- **Description**: `aidlc-git id check --kind intent|unit|bolt|story --id <id> [--intent <intent-id>] [--unit <unit>]`
  checks the id in `memory-bank/` of the current tree, in `<base>` (`git ls-tree`), in every local and remote branch
  (after `git fetch --prune`) and in the branch names of every worktree. Unit and story ids are checked within their
  intent / unit.
- **Acceptance Criteria**:
  - Distinct exit codes and JSON results for free, taken (with every location found) and check incomplete.
  - When fetch fails, the remaining sources are checked, a warning is logged and the result is "incomplete".
  - Used by intent-create, units, story-create, bolt-plan and bolt-replan instead of prose instructions (FR-18).
- **Priority**: Must

### FR-3: Removal of ordinal leftovers
- **Description**: Replace ordinal examples in `skills/construction/bolt-list.md`, `skills/inception/navigator.md`,
  `skills/inception/story-create.md`, `.specsmd/aidlc/README.md` and any other materialized file; remove legacy numeric
  id handling from `scripts/bolt-complete.cjs` and `scripts/artifact-validator.cjs`, which reject numeric ids with a
  message naming the expected format. Update `CLAUDE.md` section 4 and `memory-bank.yaml` naming to R10. Vendored
  changes go through the `aidlc-sync` patch set.
- **Acceptance Criteria**:
  - A test over the materialized `.specsmd/aidlc/` finds no ordinal id pattern (`\b\d{3}-\{`, `\b0\d\d-[a-z]`).
  - `bolt-complete.cjs` and `artifact-validator.cjs` given a numeric id exit non-zero with the format message.
  - `aidlc-sync verify` passes after the patches.
- **Priority**: Must

### FR-4: Branch naming
- **Description**: One function builds branch names from ids and one pattern validates them; the Bash guard and the
  repository hooks use the same pattern.
  - Topic: `<type>/<name>`, `<type>` ∈ `feature | fix | hotfix | release`, `<name>` kebab-case, chosen by the developer.
  - Inception: `<topic>--inception--<intent-id>`.
  - Construction: `<topic>--construction--<bolt-segment>--<intent-id>`, `<bolt-segment>` = bolt id without the intent
    hash (`<unit-slug>-<bolt-slug>`).
  - Operations: `<topic>--operations--<intent-id>`.
  - The hash appears exactly once, at the end of the name; legacy bolts without hash use the bolt id as segment.
- **Acceptance Criteria**:
  - Example: bolt `git-cli-naming-87d7fac1` of intent `git-workflow-87d7fac1` in topic `feature/git-workflow` →
    `feature/git-workflow--construction--git-cli-naming--git-workflow-87d7fac1`.
  - A generated name longer than the configured limit (default 120) is rejected with the ids to shorten; no truncation.
  - `release/<version>` and `hotfix/<name>` follow FR-12.
- **Priority**: Must

### FR-5: Worktree providers
- **Description**: Worktrees are created through Orca (`orca worktree create --name <branch> --base-branch <base>
  --parent-worktree branch:<parent>`) when `worktree_provider: orca` and `orca status` reports a reachable runtime;
  otherwise through `git worktree add` at `<worktree_root>/<branch with "/" replaced by "-">`. Orca calls go through an
  interface with a fake in tests.
- **Acceptance Criteria**:
  - After an Orca create the CLI renames the created branch to the FR-4 name only when the branch has no own commits
    and its head equals the expected base; otherwise it stops with an error and changes nothing further.
  - In both providers the CLI verifies branch name, worktree path and base commit, and records `provider`, `branch`,
    `worktree` (actual path) and `base_commit` (FR-14).
  - Fallback to git is logged with the reason (unreachable runtime or disabled in config).
- **Priority**: Must

### FR-6: Topic start
- **Description**: `aidlc-git topic start --type <type> --name <name> --intent <intent-id>` runs `git fetch`, creates the
  topic branch from `<remote>/<base>` (`<remote>/main` for hotfix) without changing the local base branch, creates the
  topic worktree, then the inception work branch and worktree from the topic branch.
- **Acceptance Criteria**:
  - Refuses when the topic branch, the inception branch or a worktree path already exists.
  - Writes the `git:` block of `requirements.md` (FR-14) and a git event in `inception-log.md`.
- **Priority**: Must

### FR-7: Stage start and bolt start
- **Description**: `aidlc-git stage start --intent <id> --stage inception|operations` and
  `aidlc-git bolt start <bolt-id>` create the work branch and worktree from the tip of the topic branch.
- **Acceptance Criteria**:
  - `bolt start` refuses when a bolt of `requires_bolts` is not contained in the topic branch
    (`git merge-base --is-ancestor <integrated_commit> <topic>`), naming the missing bolts.
  - Records the `git:` block of `bolt.md` (or `operations_branch` in `requirements.md`) and a log entry.
- **Priority**: Must

### FR-8: Stage commit
- **Description**: `aidlc-git commit --intent <id> --stage <stage> [--bolt <id>] --summary <text>` commits the
  artifacts of the current stage with a message from the templates (FR-15).
- **Acceptance Criteria**:
  - Refuses on protected branches and on a branch that is not the recorded branch of the given intent / bolt.
  - Refuses when there is nothing to commit; never adds files outside the stage paths.
- **Priority**: Must

### FR-9: Integrate
- **Description**: `aidlc-git integrate --intent <id> (--stage inception|operations | --bolt <id>)` runs in the topic
  worktree: `git merge --no-ff` of the work branch with a generated message (changed paths grouped by module), records
  `integrated_commit`, then removes the worktree through its provider and deletes the merged branch. With
  `bolt_integration: pr` it prepares an MR/PR to the topic branch instead (FR-11).
- **Acceptance Criteria**:
  - On a conflict: `git merge --abort`, the topic worktree is clean and on the pre-merge commit, the conflicting files
    are reported; no automatic resolution.
  - Worktree removal and branch deletion happen only after `git merge-base --is-ancestor <branch> <topic>` succeeds.
  - A dirty work worktree blocks the integration.
- **Priority**: Must

### FR-10: Intent finish gate
- **Description**: `aidlc-git intent finish <intent-id>` refuses unless all bolts and units of the intent are complete
  and integrated, no work branch of the intent is unmerged, `docs/en/` and `docs/ru/` contain mirrored file names
  changed by the intent (and README files if affected), and the diff to `<remote>/<base>` has no agent-mention pattern
  (A8) outside the allowed paths. On success it writes the MR/PR title and body (FR-15).
- **Acceptance Criteria**: each failed condition is reported with its evidence; exit code distinguishes refused from
  error.
- **Priority**: Must

### FR-11: Publish with confirmation
- **Description**: `aidlc-git pr prepare` writes the title and body to a file; `aidlc-git publish --confirm` pushes the
  branch and opens the MR/PR through `pr_tool`. Nothing is pushed or opened by any other command.
- **Acceptance Criteria**:
  - Without `--confirm`, `publish` prints the exact commands and exits without side effects.
  - Topic → base, `release/*` → `main` + `dev`, `hotfix/*` → `main` + `dev` are always MR/PRs.
- **Priority**: Must

### FR-12: Release and hotfix
- **Description**: `release start --version <semver>` creates `release/<version>` from `<remote>/dev`;
  `release finish` prepares MR/PRs to `main` and `dev` and the tag `v<version>`; `hotfix start --name <name>` from
  `<remote>/main`; `hotfix finish --version <semver>` likewise. `operations/build` takes the version tag from the CLI.
- **Acceptance Criteria**: invalid SemVer is rejected; an existing tag or branch is rejected; tags are created locally
  and published only through `publish --confirm`.
- **Priority**: Should

### FR-13: Status
- **Description**: `aidlc-git status [--intent <id>]` lists topic branch, work branches and worktrees with provider and
  merge state (unmerged / integrated / missing), read from the `git:` blocks; legacy artifacts are marked as such.
- **Acceptance Criteria**: text and JSON output; a recorded branch or worktree missing on disk is reported.
- **Priority**: Must

### FR-14: Recorded state
- **Description**: `requirements.md` frontmatter `git:` holds `topic_branch`, `base_branch`, `topic_worktree`,
  `inception_branch`, `operations_branch`; `bolt.md` frontmatter `git:` holds `provider`, `branch`, `worktree`,
  `base_commit`, `integrated_commit`. Inception and construction logs get entries for branch creation and integration.
  `aidlc-gate init` uses `git.base_commit` per A2.
- **Acceptance Criteria**:
  - Frontmatter writes are atomic and keep other keys unchanged.
  - `aidlc-gate init` refuses when `HEAD` does not descend from `git.base_commit` or the branch differs from
    `git.branch`; without `git:` it keeps the current behavior.
- **Priority**: Must

### FR-15: Message templates
- **Description**: Templates for stage commits (`docs(<scope>): record stage <stage> of bolt <bolt-id>`), completion
  commits (`docs(<scope>): complete bolt <bolt-id>`), inception commits, integration merges
  (`merge(<intent-id>): integrate bolt <bolt-id>` / `integrate stage <stage>`) with a per-path change list, and MR/PR
  bodies (summary, changes per module, breaking changes, verification steps) following the `commit:` rules of
  `git.yaml` (FR-21). Messages are built from the diff: the body lists every changed path from the staged diff
  (`git diff --cached --name-status`, for merges the diff of the merged branch) with its change kind, grouped by module;
  the summary is supplied by the caller after reading that diff. No length limit applies to commit or MR/PR text.
- **Acceptance Criteria**: every generated message passes the `commit-msg` rules (FR-17); no `commit.forbidden_patterns`
  match appears in generated text; the body lists exactly the paths of the diff.
- **Priority**: Must

### FR-16: Bash guard rules
- **Description**: `aidlc-hook pre-tool-use` for `Bash` blocks: commit, merge (except `--ff-only` to the remote
  branch), rebase, reset and push on `main` / `dev`; force push to topic and work branches; creating a branch whose name
  does not match FR-4; `git commit` messages given inline (`-m`, `-F`) that are not Conventional Commits with an allowed
  type or that contain an attribution trailer; `aidlc-git publish`, raw `git push` and `gh pr create` as human-only.
- **Acceptance Criteria**:
  - The calls of `aidlc-git` and `aidlc-gate` themselves are not blocked (the guard sees only the outer command).
  - Each blocked form has a test with the message naming the rule.
- **Priority**: Must

### FR-17: Repository git hooks
- **Description**: Tracked `commit-msg`, `pre-commit` and `pre-push` hooks in `integrations/specsmd/githooks/` call
  `aidlc-hook` and apply the rules of FR-4, FR-15 and FR-16 to developers. Installed explicitly by
  `aidlc-git hooks install` (`core.hooksPath`), removed by `hooks uninstall`.
- **Acceptance Criteria**: commits to `main` / `dev`, non-conforming messages, attribution trailers and pushes to
  protected branches are refused in a temporary repository; nothing is installed implicitly.
- **Priority**: Must

### FR-18: Skill wiring
- **Description**: Replace the prose git instructions per R8: intent-create (`id new`, `id check`, `topic start`);
  requirements, units, story-create, bolt-plan (`id check`, commit at each checkpoint); review (`integrate --stage
  inception`); bolt-start step 6 (`bolt start`), step 9 (commit), step 10 and `bolt-complete.cjs` (completion commit,
  `integrate --bolt`); bolt-replan (`id check`, explicit handling of a split or renamed bolt with an existing branch);
  operations/build (version tag, `stage start --stage operations`); route-request and analyze-context (read `git:`
  blocks). All through the `aidlc-sync` patch set.
- **Acceptance Criteria**: `aidlc-sync verify` passes; each listed skill names the exact CLI call at its step.
- **Priority**: Must

### FR-19: Configuration
- **Description**: `memory-bank/git.yaml` (schema `aidlc-git/v1`): `base_branch`, `protected_branches`, `remote`,
  `worktree_provider: orca|git`, `worktree_root`, `bolt_integration: local-merge|pr`, `merge_strategy: no-ff`,
  `pr_tool`, `name_max_length` (120, branch names only), `commit:` (FR-21), validated like
  `memory-bank/verification.yaml`.
- **Acceptance Criteria**: an invalid file is rejected with the path of each error; missing optional keys take the
  documented defaults.
- **Priority**: Must

### FR-21: Commit rules configured at project initialization
- **Description**: The `commit:` section of `memory-bank/git.yaml` holds the commit and MR/PR text rules:
  `convention` (`conventional-commits`), `types` (A7), `scope` (`required` | `optional`), `body_required`,
  `forbidden_patterns` (A8, regular expressions, case-sensitive), `language` (`en` | `ru` | `any`) and `style` (free
  text describing the writing style; default: `CLAUDE.md` section 2). There is no length rule. `aidlc-git config init`
  writes a validated `git.yaml` from options (defaults for omitted ones) and refuses to overwrite an existing file. The
  `master/project-init` skill asks for these rules with the defaults shown and calls `config init`. The validator
  (FR-15, FR-16, FR-17) reads every rule from this section; `language` and `style` guide message authors and are not
  validated.
- **Acceptance Criteria**:
  - Changing `commit.types`, `commit.scope`, `commit.body_required` or `commit.forbidden_patterns` changes the result of
    the validator, the Bash guard and the `commit-msg` hook without code changes.
  - `config init` without options writes the defaults; with an existing `git.yaml` it exits 3 and changes nothing.
  - `project-init` names the `config init` call and shows each default.
- **Priority**: Must

### FR-20: Documentation
- **Description**: Bilingual guides in `docs/en/` and `docs/ru/` (mirrored names) and README updates: workflow,
  commands, configuration, hook installation, id format, Orca behavior, troubleshooting of conflicts.
- **Acceptance Criteria**: `intent finish` of this intent passes the documentation check of FR-10.
- **Priority**: Must

---

## Non-Functional Requirements

### Performance
| Requirement | Metric | Target |
|-------------|--------|--------|
| Local commands | Wall time without network on a repository with 100 branches | < 2 s for `id check` (without fetch), `status`, `commit` |

### Scalability
| Requirement | Metric | Target |
|-------------|--------|--------|
| Parallel work | Concurrent bolt worktrees of one intent | No shared mutable file outside the work branch except the topic worktree during `integrate` |

### Security
| Requirement | Standard | Notes |
|-------------|----------|-------|
| Subprocesses | argv only | No shell strings; branch names and ids validated before any git call |
| Destructive operations | merge verification | Branch deletion, worktree removal and reset only after an `--is-ancestor` check |
| Network | explicit | Only `git fetch` runs implicitly; push and MR/PR only through `publish --confirm` |

### Reliability
| Requirement | Metric | Target |
|-------------|--------|--------|
| Failure state | Repository after any refused or failed command | Clean, on the pre-command commit, with the reason in the output |
| Determinism | Same inputs and repository state | Same names, messages and exit codes (except the random nonce of `id new`) |

### Compliance
| Requirement | Standard | Notes |
|-------------|----------|-------|
| Project rules | `CLAUDE.md` sections 1-7 | Bilingual comments, bilingual docs, no agent mentions in visible artifacts |
| Tests | temporary repositories | No network and no real remote; Orca behind a fake |

---

## Constraints (intent-specific)

- Same conventions as `aidlc-gate` / `aidlc-sync`: `src/shared/` primitives, exit-code table, logging, `--json`.
- Code units: `default_bolt_type: tdd-verified-construction-bolt`; documentation-only units:
  `simple-construction-bolt`.

## Assumptions

| Assumption | Risk if Invalid | Mitigation |
|------------|-----------------|------------|
| Renaming the branch of an Orca worktree keeps Orca tracking it by path (observed once) | Orca loses the link to the worktree | `status` reports the mismatch; provider fallback to git |
| `orca worktree create` keeps the current CLI options | Orca provider breaks on update | Provider behind an interface; fallback to git |
| The remote accepts the push of tags created locally | Release tags fail to publish | `publish` reports the failure without retrying destructively |

## Open Questions

| Question | Owner | Due Date | Resolution |
|----------|-------|----------|------------|
| none | - | - | - |

## Scope Changes During Construction

| Date | Change | Reason | Impact |
|------|--------|--------|--------|
| 2026-10-09T12:12:04Z | FR-21 commit rules configurable at project initialization (`commit:` section: convention, types, scope, body_required, forbidden_patterns, language, style); no length limits on commit text; messages built from the diff; FR-15, FR-19, A7, A8 updated | Developer request during bolt `git-cli-foundation-87d7fac1` | Stories `validate-commit-messages`, `git-config-schema`, `render-message-templates` changed; new stories `init-git-config` (bolt `git-cli-delivery-87d7fac1`) and `wire-project-init-commit-rules` (bolt `git-skill-wiring-skills-87d7fac1`) |

## Source Request

### Problem

The AI-DLC flow vendored in `.specsmd/aidlc/` has no git steps. Agents and skills do not create branches or
worktrees, do not commit stage artifacts, do not integrate bolts and do not prepare MR/PRs. The Gitflow rules of
`CLAUDE.md` (section 3) and the identifier rules (section 4) are followed only by discipline. Observed consequences:

- Work branches, stage commits and `merge(<intent>): integrate bolt <bolt-id>` commits are made by hand and vary in
  form.
- Nothing prevents commits, merges or pushes to `main` and `dev`.
- Branch and worktree names are not recorded in memory-bank artifacts.
- Ordinal identifiers survive in upstream skills and scripts (examples `001-{unit-name}` in
  `skills/construction/bolt-list.md` and `navigator.md`, `001-{title-slug}.md` in `skills/inception/story-create.md`,
  `001-{title}.md` in `.specsmd/aidlc/README.md`, legacy `016` id handling in `scripts/bolt-complete.cjs`, legacy
  `001-name` match in `scripts/artifact-validator.cjs`).

### Decisions already made

- **Separate inception branch.** Inception runs in its own work branch and worktree and is merged into the topic
  branch after review. The topic branch receives only reviewed results.
- **Worktree provider: Orca first, git as fallback.** The CLI creates worktrees through
  `orca worktree create --name <...> --base-branch <topic> --parent-worktree branch:<topic>` so they are visible and
  linked in Orca IDE. When the Orca runtime is unreachable (`orca status`) or disabled in config, it falls back to
  `git worktree add`. In both cases the CLI verifies the result (branch, path, base commit) and records it.
- **Bolt integration into the topic branch:** local `--no-ff` merge by default, MR/PR as a configuration option.
  Topic → `dev`, `release/*` → `main` + `dev` and `hotfix/*` → `main` + `dev` always go through MR/PR.
- **Push and MR/PR creation are never automatic.** The CLI prepares the title and body; pushing and opening the
  MR/PR require explicit confirmation from the developer.

### R1. Identifiers: symbolic, collision-free, independent of branch names

- Intent, unit, bolt and story ids are kebab-case slugs as in `CLAUDE.md` section 4 and `memory-bank.yaml`: intent
  `<intent-slug>`, unit `<unit-slug>`, bolt `<unit-slug>-<bolt-slug>`, story `<story-slug>.md`. No ordinal prefixes,
  counters or values derived from the number of existing items.
- Ids are the source of truth. Branch names are derived from ids, never the other way round: no code or skill parses
  an id out of a branch name. The mapping id → branch → worktree is stored in artifact frontmatter (R4) and read from
  there. Renaming or recreating a branch does not change any id.
- Ordering of bolts is expressed only through `requires_bolts` / `enables_bolts`, never through id order.
- Uniqueness check is one deterministic command
  (`aidlc-git id check --kind intent|unit|bolt|story --id <id> [--unit <unit>]`) used by intent-create, units,
  bolt-plan, bolt-replan and story-create instead of the current prose instructions. It checks: `memory-bank/` of the
  current tree, `dev` (`git ls-tree`), every local and remote branch (after `git fetch --prune`, skipped with a
  warning when offline), and branch names of every worktree. Exit code distinguishes free, taken (with the location)
  and check incomplete.
- Remove the ordinal leftovers listed in Problem: replace examples with symbolic ids; drop legacy numeric id support
  in `bolt-complete.cjs` and `artifact-validator.cjs` (or reject numeric ids with a clear error). Changes to vendored
  files go through the `aidlc-sync` patch set.

### R2. Branch naming

- Topic branch: `<type>/<name>`, `<type>` ∈ `feature | fix | hotfix | release`, `<name>` kebab-case. Created from
  `dev` (`main` for hotfix). `<name>` is chosen by the developer and is not required to equal the intent id; one topic
  branch holds one intent.
- Work branches: `<type>/<name>--<stage>[--<bolt-id>][--<intent-id>]`, separator `--`:
  - inception: `<topic>--inception--<intent-id>`
  - construction: `<topic>--construction--<bolt-id>--<intent-id>`
  - operations: `<topic>--operations--<intent-id>`
- The CLI builds names from ids with one function and validates any name against one pattern; the same pattern is
  used by the hook (R6). Define the behavior when a generated name exceeds a length limit (reject with a message; no
  silent truncation that could produce collisions).
- Worktree directory name: the branch name with `/` replaced by `-`, matching the existing Orca layout
  (`workspaces/Clodus/feature-git-workflow`).

### R3. CLI `aidlc-git`

New binary in `integrations/specsmd/src/bin/aidlc-git.ts`, built on `src/shared/git.ts`, with the same conventions as
`aidlc-gate` and `aidlc-sync` (exit codes, logging, JSON output, argv-only subprocesses, no shell strings). Commands:

- `id check` — R1.
- `topic start --type <type> --name <name> --intent <intent-id>` — creates the topic branch from an up-to-date base,
  then the inception work branch and worktree.
- `stage start --intent <id> --stage inception|operations` and `bolt start <bolt-id>` — create the work branch and
  worktree from the topic branch. `bolt start` refuses when a bolt from `requires_bolts` is not yet contained in the
  topic branch (`git merge-base --is-ancestor`), naming the missing bolts.
- `commit --intent <id> --stage <stage> [--bolt <id>] --summary <text>` — commits the artifacts of the current stage
  with a Conventional Commits message built from a template (R5). Refuses on protected branches and on branches that
  do not belong to the given intent/bolt.
- `integrate --intent <id> (--stage inception|operations | --bolt <id>)` — `--no-ff` merge of the work branch into the
  topic branch with a generated body (changed paths grouped by module), then removes the worktree and the merged
  branch. On conflicts: stop, leave the repository in a clean, documented state, report the conflicting files. Never
  resolve conflicts automatically.
- `intent finish <intent-id>` — gate before the MR/PR to `dev` (R7) and generation of the MR/PR title and body.
- `release start|finish`, `hotfix start|finish` — Gitflow for `release/*` and `hotfix/*`.
- `status` — the topic branch, work branches and worktrees of an intent with their merge state.

### R4. Recorded state

- `requirements.md` of the intent: frontmatter block `git:` with `topic_branch`, `base_branch`, `inception_branch`,
  `operations_branch`.
- `bolt.md`: `git:` block with `branch`, `worktree`, `base_commit`, `integrated_commit`.
- For `tdd-verified-construction-bolt`, `bolt start` and `aidlc-gate init` must agree on `base_commit`; define which
  one records it and how the other checks it.
- Construction and inception logs get entries for branch creation and integration.

### R5. Messages

- Templates for stage commits, completion commits, integration merges and MR/PR bodies, following `CLAUDE.md`
  section 2 (English, Conventional Commits, dry technical text, list of concrete changes).
- Existing practice to keep: `docs(<scope>): record stage <stage> of bolt <bolt-id>`,
  `docs(<scope>): complete bolt <bolt-id>`, `merge(<intent>): integrate bolt <bolt-id>` with a per-path change list.
- No attribution trailers and no mention of agents outside the allowed paths of `CLAUDE.md` section 1.

### R6. Enforcement

- Extend `aidlc-hook pre-tool-use` (Bash guard) to block: commit, merge, rebase, reset and push on `main` and `dev`;
  force push to topic branches; creating branches whose names do not match R2; commit messages that are not
  Conventional Commits or contain attribution trailers.
- Add a repository `commit-msg` hook (and protected-branch check in `pre-commit` / `pre-push`) so the same rules apply
  to developers, not only to agents. Installation must be explicit and documented.
- The hook must not block the git calls made by `aidlc-git` and `aidlc-gate` themselves.

### R7. Intent completion gate

`intent finish` refuses unless: all bolts and units of the intent are complete and integrated into the topic branch;
no work branch of the intent is left unmerged; documentation exists in both `docs/en/` and `docs/ru/` with mirrored
file names (and README files if affected); the diff to `dev` contains no agent mentions outside the allowed paths.

### R8. Skill wiring

Call the CLI from fixed points and replace the prose git instructions:

- `inception/intent-create`: id check, topic start.
- `inception/requirements`, `units`, `story-create`, `bolt-plan`: id check; commit at each checkpoint.
- `inception/review`: integrate `--stage inception`.
- `construction/bolt-start`: step 6 → bolt start; step 9 → commit; step 10 and `scripts/bolt-complete.cjs` →
  completion commit and integrate `--bolt`.
- `construction/bolt-replan`: id check; a split or renamed bolt that already has a branch is handled explicitly.
- `operations/build`: version tag from the CLI; operations stage branch via stage start.
- `master/route-request` and `analyze-context`: read the `git:` blocks to report where work lives.

### R9. Configuration

`memory-bank/git.yaml`: `base_branch`, `protected_branches`, `remote`, `worktree_provider: orca|git`, worktree root,
`bolt_integration: local-merge|pr`, `merge_strategy: no-ff`, `pr_tool`, name length limit. Validated against a
schema like `memory-bank/verification.yaml`.

### R10. Collision-free id creation across branches (added at Checkpoint 1, 2026-10-09)

Rationale: the check of R1 sees only ids that already exist in `memory-bank/`, `dev`, branches and worktrees at the
moment of the check; two branches that have not pushed yet can pick the same slug. Ids must therefore be unique by
construction, without coordination between branches.

- Intent id: `<intent-slug>-<hash>`, where `<hash>` is 8 lowercase hex characters from a cryptographically random
  nonce (4 bytes), generated once at intent creation and stored in the artifacts. Re-creating an intent with the same
  slug produces a different id. Example: `git-workflow-87d7fac1`.
- Bolt id: `<unit-slug>-<bolt-slug>-<intent-hash>`; the hash is the hash of the owning intent, a bolt has no nonce of
  its own. Bolts of different intents cannot collide; within one intent the `<unit-slug>-<bolt-slug>` part must be
  unique (checked by `id check` against the intent's branches and worktrees).
- Unit id: `<unit-slug>`, unique within the intent (directory `memory-bank/intents/<intent-id>/units/`).
- Story id: `<story-slug>.md`, unique within the unit.
- `id check` (R1) stays as a guard against random hash collisions and slug collisions inside one intent.
- The hash is never parsed out of a branch name (R1); the CLI reads it from the intent artifacts.
- In a branch name the hash appears once, at the end, as part of the intent id; the bolt segment of a construction
  branch is the bolt id without the hash (FR-4).
- Unit slugs carry no intent prefix.
- Existing ids of `verification-agents` are not renamed (legacy format without hash).
- `CLAUDE.md` section 4, `.specsmd/aidlc/memory-bank.yaml` (naming) and the upstream skills that describe id formats
  are updated to this format (vendored files through the `aidlc-sync` patch set).

### Constraints

- Follow `CLAUDE.md` in full: symbolic ids, bilingual comments (EN then RU), bilingual docs, Gitflow, no agent
  mentions in visible artifacts.
- Code units use `default_bolt_type: tdd-verified-construction-bolt`; documentation-only units use
  `simple-construction-bolt`.
- Git behavior is tested against temporary repositories (no network, no real remote); Orca calls behind an interface
  with a fake in tests.
- No destructive operation (branch deletion, worktree removal, reset) without verifying the branch is merged.

### Expected units (proposal, refine during inception)

- `git-cli` — `aidlc-git` commands, naming, id check, recorded state, message templates.
- `git-guards` — hook rules and repository git hooks.
- `git-skill-wiring` — skill and script patches through `aidlc-sync`, removal of ordinal leftovers.
- `git-workflow-docs` — `docs/en/` and `docs/ru/` guides and README updates.

### Out of scope

- Automatic conflict resolution.
- Automatic push or MR/PR creation without confirmation.
- CI pipeline changes beyond running the new tests.

## Observations During Intent Creation

- `orca worktree create --name feature/git-workflow--inception--git-workflow` (Orca runtime reachable) created the
  branch `MorozFir/feature-git-workflow-inception-git-workflow` and the directory
  `feature-git-workflow-inception-git-workflow`: Orca prefixes the branch with the account name, replaces `/` and
  `--` with `-`, and ignores the requested branch name. The branch was renamed by hand to
  `feature/git-workflow--inception--git-workflow` (no commits on it at that moment); Orca kept tracking the worktree
  by path. This contradicts R2 (worktree directory name) and the verification step of the Orca provider decision.
- `aidlc-gate init` records `base_commit` as `HEAD` of the bolt worktree at the moment of `init`
  (`integrations/specsmd/src/gate/loop/commands-lifecycle.ts`), after the bolt branch exists and possibly after
  stage commits.
| 2026-10-09T12:32:07Z | A8: built-in default `forbidden_patterns` = attribution signatures only (`Co-[Aa]uthored-[Bb]y:`, `[Gg]enerated (with|by)`); product-name patterns only in the project `git.yaml` | Developer decision at CP-B of `git-cli-foundation-87d7fac1`: signatures forbidden by default; `CLAUDE.md` section 1 forbids product names in source code | `git-config-schema#AC-1`, `#AC-5`; `validate-commit-messages#AC-3`; two locked tests |
